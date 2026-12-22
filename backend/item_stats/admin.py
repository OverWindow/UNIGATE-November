from datetime import datetime, timezone

from django.contrib import admin
from django.core.exceptions import PermissionDenied, ValidationError
from django.core.paginator import Paginator
from django.db import DatabaseError, transaction
from django.http import Http404, HttpResponseNotAllowed, QueryDict
from django.shortcuts import get_object_or_404
from django.template.response import TemplateResponse
from django.urls import path
from django.utils.timezone import localtime
from unfold.admin import ModelAdmin

from pbt.bank import BankNotReady, load_set
from pbt.models import Exam

from .models import ItemStats
from .rasch import MIN_INFORMATIVE_RESPONSES
from .services import exam_stats_for_items


STATUS_LABELS = {
    "calibrated": "추정값 있음",
    "unestimated": "미추정",
    "no_responses": "응답 없음",
    "pending": "미집계",
}
FORMAT_LABELS = dict(Exam._meta.get_field("exam_format").choices)
SECTION_LABELS = dict(Exam._meta.get_field("section").choices)
COVERAGE_COUNTS = {"responded": "responded_count", "calibrated": "calibrated_count"}
EXAMS_PER_PAGE = 5
# Seeded estimates use this cutoff until live responses are first aggregated.
EMPTY_LIVE_CUTOFF = datetime(1970, 1, 1, tzinfo=timezone.utc)


def _status_detail(status, stats):
    if status != "unestimated":
        return status, ""

    count = stats["responseCount"]
    # Rates round half up to 0.01%. At 20,000 responses one miss can round to 100%.
    if stats["correctRate"] == 100 and count < 20_000:
        return "extreme", "전원 정답"
    if stats["correctRate"] == 0 and count <= 20_000:
        return "extreme", "전원 오답"
    if count < MIN_INFORMATIVE_RESPONSES:
        return status, "응답 부족"
    return status, "기타 추정 조건 미충족"


def _item_rows(items, stats_by_item):
    rows = []
    for position, item_id in items:
        stats = stats_by_item.get(item_id)
        live_as_of = calibrated_at = None
        status = "pending"
        if stats:
            cutoff = datetime.fromisoformat(stats["statsAsOf"])
            if cutoff != EMPTY_LIVE_CUTOFF:
                live_as_of = localtime(cutoff)
                status = "unestimated" if stats["responseCount"] else "no_responses"
            if stats["irtDifficulty"] is not None:
                status = "calibrated"
            if stats["irtCalibratedAt"]:
                calibrated_at = localtime(datetime.fromisoformat(stats["irtCalibratedAt"]))
        status_class, reason = _status_detail(status, stats)
        rows.append({
            "position": position, "status": status, "status_label": STATUS_LABELS[status],
            "status_class": status_class, "reason": reason,
            "stats": stats, "live_as_of": live_as_of, "calibrated_at": calibrated_at,
        })
    return rows


def _exam_reports(exams, *, include_rows=False):
    forms = []
    item_ids = set()
    for exam in exams:
        try:
            with transaction.atomic():
                questions = load_set(exam.source_set_id, exam.section, exam.exam_format)
        except (BankNotReady, DatabaseError):
            forms.append((exam, None))
            continue
        items = []
        for question in questions:
            item_id = question["source_item_id"]
            item_ids.add(item_id)
            items.append((question["position"], item_id))
        forms.append((exam, items))

    stats_by_item = exam_stats_for_items(item_ids, include_scale=include_rows)
    for exam, items in forms:
        rows = _item_rows(items or (), stats_by_item)
        has_live_stats = any(row["live_as_of"] for row in rows)
        calibrated_count = sum(row["status"] == "calibrated" for row in rows)
        yield {
            "exam": exam, "bank_unavailable": items is None, "total_count": len(rows),
            "responded_count": sum(1 for row in rows if row["live_as_of"] and row["stats"]["responseCount"] > 0),
            "calibrated_count": calibrated_count, "has_live_stats": has_live_stats,
            "has_stats": has_live_stats or calibrated_count > 0, "rows": rows if include_rows else [],
        }


def _list_filters(query):
    filters = QueryDict(mutable=True)
    for key, choices in (("format", FORMAT_LABELS), ("section", SECTION_LABELS), ("coverage", COVERAGE_COUNTS)):
        value = query.get(key)
        if value in choices:
            filters[key] = value
    return filters


def _exam_overview(filters, page_number):
    exams = Exam.objects.order_by("exam_format", "section", "display_order", "pk")
    if "format" in filters:
        exams = exams.filter(exam_format=filters["format"])
    if "section" in filters:
        exams = exams.filter(section=filters["section"])

    count_field = COVERAGE_COUNTS.get(filters.get("coverage"))
    if count_field:
        # Filter by coverage before paginating the matching exams.
        matching = sorted(
            (report for report in _exam_reports(exams) if report[count_field] > 0),
            key=lambda report: report["calibrated_count"] == 0,
        )
        page = Paginator(matching, EXAMS_PER_PAGE).get_page(page_number)
        overview = page.object_list
        exam_count = exams.count()
    else:
        page = Paginator(exams, EXAMS_PER_PAGE).get_page(page_number)
        overview = list(_exam_reports(page.object_list))
        exam_count = page.paginator.count
    return {
        "overview": overview, "page_obj": page, "exam_count": exam_count,
        "format_choices": FORMAT_LABELS.items(), "section_choices": SECTION_LABELS.items(),
    }


@admin.register(ItemStats)
class ItemStatsAdmin(ModelAdmin):
    def get_urls(self):
        return [path("", self.admin_site.admin_view(self.changelist_view), name="item_stats_itemstats_changelist")]

    def has_view_permission(self, request, obj=None):
        return request.user.has_perm("item_stats.view_itemstats")

    def has_add_permission(self, request):
        return False

    def has_change_permission(self, request, obj=None):
        return False

    def has_delete_permission(self, request, obj=None):
        return False

    def changelist_view(self, request, extra_context=None):
        if not self.has_view_permission(request):
            raise PermissionDenied
        if request.method not in ("GET", "HEAD"):
            return HttpResponseNotAllowed(["GET", "HEAD"])

        list_filters = _list_filters(request.GET)
        try:
            page_number = max(1, int(request.GET.get("page", 1)))
        except ValueError:
            page_number = 1
        exam_id = request.GET.get("exam")
        if exam_id:
            try:
                exam = get_object_or_404(Exam, pk=exam_id)
            except ValidationError:
                raise Http404 from None
            report, = _exam_reports([exam], include_rows=True)
            selected_status = request.GET.get("status", "")
            if selected_status not in STATUS_LABELS:
                selected_status = ""
            context = {
                **report, "selected_exam": exam, "status_choices": STATUS_LABELS,
                "selected_status": selected_status,
                "rows": [row for row in report["rows"] if not selected_status or row["status"] == selected_status],
            }
        else:
            context = _exam_overview(list_filters, page_number)
            page_number = context["page_obj"].number

        list_query = list_filters.copy()
        if page_number > 1:
            list_query["page"] = str(page_number)
        request.current_app = self.admin_site.name
        title = "문항 IRT 현황"
        return TemplateResponse(request, "admin/item_irt_status.html", {
            **self.admin_site.each_context(request), **(extra_context or {}),
            "title": title, "content_title": title, "list_filters": list_filters, "list_query": list_query, **context,
        })
