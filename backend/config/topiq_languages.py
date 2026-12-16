LANGUAGES = {
    "ko": "한국어",
    "en": "English",
    "id": "Bahasa Indonesia",
    "zh": "中文（简体）",
    "vi": "Tiếng Việt",
}


def language_prefix(language):
    return "" if language == "ko" else f"/{language}"


def language_tag(language):
    return "zh-Hans" if language == "zh" else language
