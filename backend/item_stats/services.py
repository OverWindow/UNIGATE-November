from .models import ItemStats


def exam_stats_for_versions(versions):
    """One lookup for an entire result, gated by current Hub and presented versions."""
    if not versions:
        return {}
    return {
        row.pk: {
            "correctRate": float(row.correct_rate) if row.correct_rate is not None else None,
            "responseCount": row.response_count,
            "statsAsOf": row.stats_as_of.isoformat(),
            "irtModel": row.irt_model,
            "irtDifficulty": row.irt_difficulty,
            "irtResponseCount": row.irt_response_count,
            "irtCalibratedAt": row.irt_calibrated_at.isoformat() if row.irt_calibrated_at else None,
        }
        for row in ItemStats.objects.filter(pk__in=versions)
        if versions[row.pk] == row.item_version
    }
