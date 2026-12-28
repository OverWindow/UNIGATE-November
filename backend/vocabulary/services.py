import re

from django.conf import settings
from django.db import DatabaseError, transaction
from django.db.models import Func, JSONField, TextField
from django.db.models.functions import MD5, Cast

from question_bank.models import Vocabulary, VocabularyQuestion


LEVELS = (3, 4, 5, 6)
PAGE_SIZE = 24
TRANSLATION_FIELDS = {
    "en": "english", "vi": "vietnamese", "ja": "japanese",
    "zh-Hans": "chinese_simplified", "id": "indonesian",
}


class VocabularyUnavailable(Exception):
    pass


def audio_url(word):
    if not settings.CLOUDFRONT_BASE_URL or not (word.audio_storage_bucket or "").strip():
        return None
    checksum = word.audio_file_sha256 or ""
    if not re.fullmatch(r"[a-f0-9]{64}", checksum):
        return None
    # Hub uses immutable, content-addressed MP3 paths for vocabulary audio.
    path = f"media/vocabulary-audio/{checksum}.mp3"
    if word.audio_storage_path != path:
        return None
    return f"{settings.CLOUDFRONT_BASE_URL}/{path}"


def split_words(word_ids, *, minimum_sets=0):
    """Balance ordered words across sets while retaining existing set numbers."""
    if not word_ids:
        return []
    count = max(minimum_sets, (len(word_ids) + 19) // 20)
    size, extra = divmod(len(word_ids), count)
    groups, offset = [], 0
    for index in range(count):
        end = offset + size + (index < extra)
        groups.append(word_ids[offset:end])
        offset = end
    return groups


def words_with_examples(*fields):
    # Match Hub's source_hash, including PostgreSQL's JSONB formatting and field order.
    source = Func(
        "korean", "part_of_speech", "english", "vietnamese", "japanese", "chinese_simplified", "indonesian",
        "example_korean", "example_english", "topik_level", function="jsonb_build_array", output_field=JSONField(),
    )
    return Vocabulary.objects.only("example_korean", "example_english", "example_details", *fields).annotate(
        example_source_hash=MD5(Cast(source, TextField())),
    )


def word_examples(word):
    details = word.example_details
    if not isinstance(details, dict) or details.get("source_hash") not in (None, word.example_source_hash):
        details = {}
    primary = {field: details.get(f"primary_{field}") for field in TRANSLATION_FIELDS.values()}
    primary.update(korean=word.example_korean, english=word.example_english)
    extra = details.get("additional_examples")
    sentences = [primary]
    if isinstance(extra, list):
        sentences.extend(extra[:2])

    examples = []
    for sentence in sentences:
        if not isinstance(sentence, dict):
            continue
        korean = sentence.get("korean")
        if not isinstance(korean, str) or not korean.strip():
            continue
        translations = {}
        for language, field in TRANSLATION_FIELDS.items():
            value = sentence.get(field)
            translations[language] = value.strip() if isinstance(value, str) else ""
        examples.append({"korean": korean, "translations": translations})
    return examples


def source_words(sets, *, include_details=False):
    entries = [(group, list(group.items.all())) for group in sets]
    fields = ("vocabulary_id", "korean", "topik_level")
    if include_details:
        source = words_with_examples(*fields, "part_of_speech", *TRANSLATION_FIELDS.values(),
                                     "audio_storage_bucket", "audio_storage_path", "audio_file_sha256")
    else:
        source = Vocabulary.objects.only(*fields)
    words = source.in_bulk([item.vocabulary_id for _, items in entries for item in items])
    for group, items in entries:
        if not 1 <= len(items) <= 20 or [item.position for item in items] != list(range(1, len(items) + 1)):
            raise VocabularyUnavailable
        for item in items:
            word = words.get(item.vocabulary_id)
            if word is None or word.topik_level != group.topik_level:
                raise VocabularyUnavailable
    return words


def quiz_word_ids(words):
    try:
        # An unavailable question bank must not prevent word study.
        with transaction.atomic():
            return set(VocabularyQuestion.objects.filter(
                vocabulary_id__in=words, question_type="sentence_blank",
            ).values_list("vocabulary_id", flat=True).distinct())
    except DatabaseError:
        return None


def validate_question(question):
    if (not question.instruction.strip() or not question.stem.strip() or not question.explanation.strip()
            or not isinstance(question.choices, list) or len(question.choices) != 4
            or any(not isinstance(choice, str) or not choice.strip() for choice in question.choices)
            or not 1 <= question.correct_answer <= 4):
        raise VocabularyUnavailable


def word_meanings(word):
    return {language: getattr(word, field) for language, field in TRANSLATION_FIELDS.items()}


def set_summary(group, words, quiz_words):
    items = list(group.items.all())
    return {
        "id": str(group.pk), "level": group.topik_level, "number": group.set_number,
        "wordCount": len(items), "preview": [words[item.vocabulary_id].korean for item in items[:3]],
        "quizQuestionCount": (sum(item.vocabulary_id in quiz_words for item in items)
                              if quiz_words is not None else None),
    }
