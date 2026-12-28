from functools import wraps

from django.db.models import Exists, OuterRef
from django.views.decorators.http import require_GET

from .dictionary import ExampleLookupError, lookup_meaning
from .example_analysis import parse_selection, validate_example
from .models import VocabularySetItem
from .services import word_examples, words_with_examples
from .views import available, response


def lookup_errors(view):
    @wraps(view)
    def wrapped(*args, **kwargs):
        try:
            return view(*args, **kwargs)
        except ExampleLookupError as error:
            return response({"error": error.code}, error.status)
    return wrapped


def source_examples(word_id):
    if not 1 <= word_id <= 9223372036854775807:
        raise ExampleLookupError("not_found", 404)
    membership = VocabularySetItem.objects.filter(
        vocabulary_id=OuterRef("pk"), set__topik_level=OuterRef("topik_level"),
    )
    word = words_with_examples().filter(Exists(membership), pk=word_id).first()
    if word is None:
        raise ExampleLookupError("not_found", 404)
    return [example["korean"] for example in word_examples(word)]


@require_GET
@available
@lookup_errors
def example_meaning(request, word_id):
    start, end, candidates = parse_selection(request.GET)
    texts = source_examples(word_id)
    surface = request.GET["surface"]
    validate_example(texts, request.GET["version"], start, end, surface)
    return response({"surface": surface, "entries": lookup_meaning(candidates, request.GET["lang"])})
