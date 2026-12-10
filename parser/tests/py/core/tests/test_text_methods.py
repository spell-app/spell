"""Text:  `upper_case()`, `lower_case()`, `title_case()`, `text_before()`, `text_after()`.  Drawing's tests are in
`test_drawing.py`.
"""

from spell_core import Core


def test_upper_and_lower_case_nothing_is_empty(core: Core) -> None:
    assert core.upper_case(core.get_item_at("queen", 0)) == "Q"
    assert core.upper_case(None) == ""
    assert core.upper_case(True) == "TRUE"
    assert core.lower_case(3.0) == "3"
    assert core.lower_case("ACE") == "ace"


def test_title_case_capitals_each_word(core: Core) -> None:
    assert core.title_case("ace of spades") == "Ace Of Spades"
    assert core.title_case("NASA rocket") == "NASA Rocket"
    assert core.title_case("jean-luc's  1st año") == "Jean-Luc's  1st Año"
    assert core.title_case(None) == ""
    assert core.title_case(3.0) == "3"


def test_unicode_is_the_character_or_empty(core: Core) -> None:
    assert core.unicode(0x1F0A0) == "🂠"
    assert core.unicode(65.0) == "A"
    assert core.unicode(1.5) == ""
    assert core.unicode(0x110000) == ""
    assert core.unicode(None) == ""
    assert core.unicode("x") == ""


def test_text_before_and_after_cut_at_a_mark(core: Core) -> None:
    assert core.text_before("ada@example.com", "@") == "ada"
    assert core.text_after("ada@example.com", "@") == "example.com"
    assert core.text_after("/a/b/notes.md", "/", at=-1) == "notes.md"
    assert core.text_before("/a/b/notes.md", "/", at=-1) == "/a/b"
    assert core.text_before("a/b/c/d", "/", at=1) == "a/b"
    assert core.text_after("a/b/c/d", "/", at=1) == "c/d"
    assert core.text_before("a/b/c/d", "/", at=-2) == "a/b"
    assert core.text_after("report.final.pdf", ".", at=-1) == "pdf"
    assert core.text_before("Ada Lovelace", " ") == "Ada"


def test_text_cut_is_the_whole_text_when_the_mark_is_missing_too_few_or_empty(core: Core) -> None:
    assert core.text_before("scheduler", "@") == "scheduler"
    assert core.text_after("scheduler", "@") == "scheduler"
    assert core.text_before("a/b", "/", at=2) == "a/b"
    assert core.text_after("a/b", "/", at=-3) == "a/b"
    assert core.text_before("a@b", "") == "a@b"
    assert core.text_before(None, "@") == ""
    assert core.text_after(None, "@") == ""


def test_text_cut_ignores_capitals_unless_exactly(core: Core) -> None:
    assert core.text_before("aXbxc", "x") == "a"
    assert core.text_before("aXbxc", "x", exactly=True) == "aXb"
    assert core.text_after("aXbxc", "X", at=-1, exactly=True) == "bxc"
    assert core.text_before("a.b", ".") == "a"  # the mark as it is, never a pattern


def test_text_cut_every_position(core: Core) -> None:
    path = "1/2/3/4/5/6/7/8/9/10/11/12"
    for index in range(10):
        assert core.text_before(path, "/", at=index) == "/".join(str(n) for n in range(1, index + 2))
    assert core.text_after(path, "/", at=-2) == "11/12"
    assert core.text_after(path, "/", at=-1) == "12"
