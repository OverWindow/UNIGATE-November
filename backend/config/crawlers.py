import re

from django.http import HttpResponseForbidden


META_EXTERNAL_AGENT = re.compile(r"(?:^|[\s;(])meta-externalagent(?:$|[/\s;)])", re.IGNORECASE)


def is_meta_external_agent(request):
    return META_EXTERNAL_AGENT.search(request.headers.get("User-Agent", "")) is not None


def block_admin_crawler(get_response):
    def middleware(request):
        path = request.path_info
        if (path == "/admin" or path.startswith("/admin/")) and is_meta_external_agent(request):
            return HttpResponseForbidden(headers={"Cache-Control": "private, no-store"})
        return get_response(request)

    return middleware
