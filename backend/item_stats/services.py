from .models import ItemStats


def exam_stats_for_items(item_ids, *, include_scale=False):
    return {
        row.pk: {
            "correctRate": float(row.correct_rate) if row.correct_rate is not None else None,
            "responseCount": row.response_count,
            "statsAsOf": row.stats_as_of.isoformat(),
            "irtModel": row.irt_model,
            "irtDifficulty": row.irt_difficulty,
            "irtResponseCount": row.irt_response_count,
            "irtCalibratedAt": row.irt_calibrated_at.isoformat() if row.irt_calibrated_at else None,
            **({"irtScaleId": str(row.irt_scale_id) if row.irt_scale_id else None} if include_scale else {}),
        }
        for row in ItemStats.objects.filter(pk__in=item_ids)
    }
