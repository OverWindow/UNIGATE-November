import io
import uuid
from datetime import timedelta
from unittest.mock import patch

from django.core.management import call_command
from django.db import connection, transaction
from django.test import Client, TransactionTestCase
from django.test.utils import CaptureQueriesContext
from django.utils import timezone

from question_bank.models import Vocabulary, VocabularyQuestion
from ..models import VocabularySet, VocabularySetItem


class VocabularyQuizTests(TransactionTestCase):
    def setUp(self):
        with connection.cursor() as cursor:
            cursor.execute("CREATE SCHEMA topik_bank")
        with connection.schema_editor() as editor:
            editor.create_model(Vocabulary)
            editor.create_model(VocabularyQuestion)
        self.group = VocabularySet.objects.create(topik_level=3, set_number=1)
        self.empty = VocabularySet.objects.create(topik_level=3, set_number=2)
        for pk in (1, 2, 3, 4):
            Vocabulary.objects.create(
                vocabulary_id=pk, korean=f"단어{pk}", part_of_speech="명사", topik_level=3,
                english=f"word {pk}", vietnamese="", japanese="", example_korean="예문", example_english="Example",
            )
            VocabularySetItem.objects.create(
                set=self.group if pk < 4 else self.empty, vocabulary_id=pk, position=pk if pk < 4 else 1,
            )
        now = timezone.now()
        for pk, word_id, kind, position in ((1, 1, "sentence_blank", 1), (2, 1, "sentence_blank", 2),
                                            (3, 1, "sentence_blank", 3), (4, 2, "sentence_blank", 1),
                                            (5, 3, "synonym", 7)):
            VocabularyQuestion.objects.create(
                question_id=pk, vocabulary_id=word_id, question_type=kind, position=position,
                instruction="빈칸을 채우세요.", stem=f"{word_id}번 예문 ( )", choices=["보기1", "보기2", "보기3", "보기4"],
                correct_answer=2, accepted_answers=["보기2"] if kind == "sentence_blank" else [],
                explanation="두 번째 보기가 정답입니다.", provider="synthetic", model="synthetic",
                generation_id=uuid.uuid4(), source_hash="a" * 64, created_at=now, updated_at=now,
            )
        self.path = f"/api/vocabulary/sets/{self.group.pk}/questions/"
        self.check_path = self.path + "1/check/"
        self.version = now.isoformat()

    def tearDown(self):
        with connection.schema_editor() as editor:
            editor.delete_model(VocabularyQuestion)
            editor.delete_model(Vocabulary)
        with connection.cursor() as cursor:
            cursor.execute("DROP SCHEMA topik_bank")

    def feedback(self, *, version=None, path=None):
        return self.client.get(path or self.check_path, {"version": self.version if version is None else version})

    def test_one_random_blank_question_per_word_without_answer_fields_or_writes(self):
        with patch("vocabulary.views.random.choice", side_effect=lambda items: items[-1]), \
                patch("vocabulary.views.random.shuffle", side_effect=lambda items: items.reverse()), \
                transaction.atomic():
            with connection.cursor() as cursor:
                cursor.execute("SET TRANSACTION READ ONLY")
            with self.assertNumQueries(5):
                result = self.client.get(self.path)
        self.assertEqual(result.status_code, 200)
        self.assertEqual(result["Cache-Control"], "private, no-store")
        self.assertNotIn("sessionid", result.cookies)
        data = result.json()
        self.assertEqual((data["wordCount"], len(data["questions"])), (3, 2))
        self.assertEqual([q["id"] for q in data["questions"]], ["4", "3"])
        self.assertEqual(set(data), {"id", "level", "number", "wordCount", "catalogPage", "questions"})
        for question in data["questions"]:
            self.assertEqual(set(question), {"id", "instruction", "stem", "choices", "version"})
            self.assertEqual(len(question["choices"]), 4)

    def test_counts_are_distinct_words_and_empty_quiz_is_successful(self):
        catalog = self.client.get("/api/vocabulary/sets/?level=3").json()
        self.assertEqual([group["quizQuestionCount"] for group in catalog["sets"]], [2, 0])
        detail = self.client.get(f"/api/vocabulary/sets/{self.group.pk}/").json()
        self.assertEqual(detail["quizQuestionCount"], 2)
        result = self.client.get(f"/api/vocabulary/sets/{self.empty.pk}/questions/")
        self.assertEqual(result.status_code, 200)
        self.assertEqual(result.json()["questions"], [])

    def test_feedback_is_repeatable_and_read_only_without_csrf_or_selected_option(self):
        client = Client(enforce_csrf_checks=True)
        with transaction.atomic():
            with connection.cursor() as cursor:
                cursor.execute("SET TRANSACTION READ ONLY")
            result = client.get(self.check_path, {"version": self.version})
            again = client.get(self.check_path, {"version": self.version})
        self.assertEqual(result.status_code, 200)
        self.assertEqual(result.json(), again.json())
        self.assertEqual(result.json(), {
            "correctAnswer": 2, "explanation": "두 번째 보기가 정답입니다.",
            "word": {"korean": "단어1", "meanings": {"en": "word 1", "vi": "", "ja": "", "zh-Hans": "", "id": ""}},
        })
        self.assertEqual(result["Cache-Control"], "private, no-store")
        self.assertNotIn("sessionid", result.cookies)
        self.assertNotIn("csrftoken", result.cookies)

    def test_feedback_only_loads_the_requested_word_and_meanings(self):
        with self.assertNumQueries(3), patch.object(Vocabulary, "from_db", wraps=Vocabulary.from_db) as load_word:
            result = self.feedback(path=self.path + "4/check/")
        self.assertEqual(result.status_code, 200)
        self.assertEqual(result.json()["word"]["korean"], "단어2")
        load_word.assert_called_once()
        self.assertEqual(set(load_word.call_args.args[1]), {
            "vocabulary_id", "korean", "english", "vietnamese", "japanese", "chinese_simplified", "indonesian",
        })

    def test_invalid_parameters_and_methods_cannot_reveal_feedback(self):
        for params in ({}, {"version": ""}, {"version": [self.version, "old"]},
                       {"version": self.version, "selectedOption": 1}):
            with self.subTest(params=params):
                result = self.client.get(self.check_path, params)
                self.assertEqual(result.status_code, 400)
                self.assertEqual(result.json(), {"error": "invalid_parameters"})
        for method in (self.client.post, self.client.put, self.client.delete):
            self.assertEqual(method(self.check_path).status_code, 405)
        self.assertEqual(self.client.post(self.path).status_code, 405)

    def test_other_sets_non_blank_questions_and_out_of_range_ids_are_rejected(self):
        for path in (f"/api/vocabulary/sets/{self.empty.pk}/questions/1/check/", self.path + "5/check/",
                     self.path + "999999999999999999999/check/", "/api/vocabulary/sets/999999999999999999999/questions/1/check/"):
            with self.subTest(path=path):
                self.assertEqual(self.feedback(path=path).status_code, 404)
        for set_id in (9999999, 999999999999999999999):
            self.assertEqual(self.client.get(f"/api/vocabulary/sets/{set_id}/questions/").status_code, 404)

    def test_source_changes_do_not_return_feedback_for_old_options(self):
        self.assertEqual(self.feedback(version="old").status_code, 409)
        VocabularyQuestion.objects.filter(pk=1).update(updated_at=timezone.now() + timedelta(seconds=1))
        result = self.feedback()
        self.assertEqual(result.status_code, 409)
        self.assertEqual(result.json(), {"error": "question_changed"})
        VocabularyQuestion.objects.filter(pk=1).delete()
        self.assertEqual(self.feedback().status_code, 404)
        Vocabulary.objects.filter(pk=2).update(topik_level=4)
        self.assertEqual(self.client.get(self.path).status_code, 503)
        self.assertEqual(self.feedback(path=self.path + "4/check/").status_code, 503)

    def test_malformed_source_and_unavailable_table_do_not_break_word_study(self):
        for choices in (["only"], ["a", "b", {}, "d"], ["a", "b", " ", "d"], None):
            # JSON null is not SQL NULL, so use a valid JSON scalar for the final case.
            VocabularyQuestion.objects.filter(pk=1).update(choices=choices if choices is not None else "invalid")
            self.assertEqual(self.client.get(self.path).status_code, 503)
            self.assertEqual(self.feedback().status_code, 503)
        with connection.cursor() as cursor:
            cursor.execute("ALTER TABLE topik_bank.vocabulary_questions RENAME TO quiz_temporarily_unavailable")
        try:
            self.assertEqual(self.client.get(self.path).status_code, 503)
            self.assertEqual(self.feedback().status_code, 503)
            result = self.client.get(f"/api/vocabulary/sets/{self.group.pk}/")
            self.assertEqual(result.status_code, 200)
            self.assertIsNone(result.json()["quizQuestionCount"])
            self.assertEqual(len(result.json()["words"]), 3)
        finally:
            with connection.cursor() as cursor:
                cursor.execute("ALTER TABLE topik_bank.quiz_temporarily_unavailable RENAME TO vocabulary_questions")

    def test_mapping_migration_does_not_create_or_change_database_tables(self):
        self.assertFalse(VocabularyQuestion._meta.managed)
        output = io.StringIO()
        with CaptureQueriesContext(connection) as queries:
            call_command("sqlmigrate", "question_bank", "0008", stdout=output)
        sql = output.getvalue().upper()
        for mutation in ("CREATE TABLE", "ALTER TABLE", "INSERT INTO", "DROP TABLE"):
            self.assertNotIn(mutation, sql)
            self.assertFalse(any(query["sql"].upper().startswith(mutation) for query in queries))
