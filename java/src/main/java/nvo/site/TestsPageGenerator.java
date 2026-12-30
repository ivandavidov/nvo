package nvo.site;

import com.google.gson.Gson;
import com.google.gson.GsonBuilder;
import com.google.gson.JsonArray;
import com.google.gson.JsonObject;
import com.opencsv.CSVReader;
import com.opencsv.CSVReaderBuilder;
import com.opencsv.RFC4180ParserBuilder;
import nvo.ExamSubject;
import nvo.ProjectConfig;

import java.io.IOException;
import java.io.Reader;
import java.io.UncheckedIOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.TreeSet;
import java.util.function.Function;
import java.util.function.Predicate;

/**
 * Каталогът с тестовете от НВО и ДЗИ - docs/testove/: входна страница, страница за всеки клас
 * (4, 7, 10, 12) и страница за всеки предмет от матурите (12/{slug}/). Самите файлове са на сайта
 * на МОН - тук са само връзките към тях, от ръчно поддържания списък data/mon/exam-tests.csv
 * (колоните са описани в AGENTS.md). Страниците са статични, без JS.
 *
 * Usage: java -cp nvo-v2.jar nvo.site.TestsPageGenerator
 */
public final class TestsPageGenerator {

    static final String DIR = "testove";

    private static final Path DATA = Path.of(ProjectConfig.DATA_MON_DIR, "exam-tests.csv");

    private static final String BEL = "Български език и литература";
    private static final String MAT = "Математика";

    /**
     * Вторият изпит в картата за 12 клас: най-избираният предмет и най-масовото му ниво. По data/mon/dzi-2026.csv
     * английският е 13 117 от 48 162 втори изпита (математиката - 1 522), от тях 8 731 са на ниво B2;
     * английският е първи сред предметите във всяка година от 2018 насам.
     */
    private static final String TOP_CHOICE = "Английски език";
    private static final String TOP_CHOICE_LEVEL = "B2";

    /** Видовете материали (колоната kind). */
    private static final String EXAM = "изпит";
    private static final String KEY = "отговори";
    private static final String MODEL = "модел";
    private static final String SAMPLE = "примерен";
    private static final String TRIAL = "пробен";
    private static final String REFERENCE = "справка";
    private static final String AUDIO = "аудио";
    private static final String RESOURCES = "ресурси";
    private static final Set<String> KINDS = Set.of(EXAM, KEY, MODEL, SAMPLE, TRIAL, REFERENCE, AUDIO, RESOURCES);

    /** Стойностите в api/v1/tests.json (описани в IndexGenerator). */
    private static final Map<String, String> API_KINDS = Map.of(EXAM, "exam", KEY, "answers", MODEL, "model",
            SAMPLE, "sample", TRIAL, "trial", REFERENCE, "reference", AUDIO, "audio", RESOURCES, "resources");
    private static final Map<String, String> API_SESSIONS = Map.of("май", "may", "август", "august");

    /** Предметите от матурите по групи - всеки от тях има своя страница 12/{key}/. */
    private static final Map<String, List<String>> DZI_GROUPS = new LinkedHashMap<>();

    static {
        DZI_GROUPS.put("БЕЛ и математика", List.of("bel", "matematika"));
        DZI_GROUPS.put("Чужди езици", List.of("angliyski", "nemski", "frenski", "ispanski", "italianski", "ruski"));
        DZI_GROUPS.put("Природни науки", List.of("biologiya", "himiya", "fizika"));
        DZI_GROUPS.put("Обществени науки", List.of("istoriya", "geografiya", "filosofiya", "predpriemachestvo"));
        DZI_GROUPS.put("Информатика и изкуства", List.of("informatika", "it", "muzika", "izobrazitelno-izkustvo"));
    }

    private static final String MODULES = "по модули";

    /** Видовете изпит, по реда, в който се показват: без уточнение, после по желание. */
    private static final List<String> FORMS = List.of("", "по желание", "по желание, ООП", "по желание, ПП", "ООП", "ПП", MODULES);

    private static final Map<String, String> SESSIONS = Map.of("май", "май - юни", "август", "август - септември");

    /** Месеците в уточненията на моделите - по реда в учебната година. */
    private static final List<String> MONTHS = List.of("септември", "февруари");

    /** Чуждите езици и кратките им имена за заглавията на колоните на телефон. */
    private static final Map<String, String> LANGUAGE_ABBR = new LinkedHashMap<>();

    static {
        LANGUAGE_ABBR.put("Английски език", "Англ.");
        LANGUAGE_ABBR.put("Немски език", "Нем.");
        LANGUAGE_ABBR.put("Френски език", "Фр.");
        LANGUAGE_ABBR.put("Испански език", "Исп.");
        LANGUAGE_ABBR.put("Италиански език", "Ит.");
        LANGUAGE_ABBR.put("Руски език", "Рус.");
    }

    private static final List<String> LANGUAGES = List.copyOf(LANGUAGE_ABBR.keySet());

    /** Един ред от CSV-то. */
    private record Item(String grade, int year, String session, String kind, ExamSubject subject, String level, String form,
                        String variant, String answers, long bytes, String url) {
    }

    private final Path docs = Path.of(ProjectConfig.DOCS_DIR);
    private final List<Item> items;

    private TestsPageGenerator(List<Item> items) {
        this.items = items;
    }

    public static void main(String[] args) throws IOException {
        new TestsPageGenerator(read()).generate();
    }

    /** За началната страница: годините и броят на тестовете. */
    static Map<String, Object> summary() {
        List<Item> exams = read().stream().filter(TestsPageGenerator::isExam).toList();
        return Map.of("range", range(exams), "count", tests(exams));
    }

    // ── Данните ─────────────────────────────────────────────────────────────

    private static List<Item> read() {
        Map<String, ExamSubject> byName = new HashMap<>();
        ExamSubject.ALL.forEach(s -> byName.put(s.name(), s));
        List<Item> list = new ArrayList<>();
        Set<String> urls = new LinkedHashSet<>();
        Set<String> events = new LinkedHashSet<>();
        try (Reader in = Files.newBufferedReader(DATA, StandardCharsets.UTF_8);
             CSVReader csv = new CSVReaderBuilder(in).withCSVParser(new RFC4180ParserBuilder().build()).build()) {
            for (String[] c : csv) {
                if (c[0].equals("grade")) {
                    continue;
                }
                String where = DATA.getFileName() + " line " + csv.getLinesRead() + ": ";
                if (c.length != 11) {
                    throw new IllegalStateException(where + "expected 11 columns, got " + c.length);
                }
                ExamSubject subject = byName.get(c[4]);
                if (subject == null || !KINDS.contains(c[3]) || !FORMS.contains(c[6])) {
                    throw new IllegalStateException(where + "unknown subject, kind or form: " + c[4] + " / " + c[3] + " / " + c[6]);
                }
                if (!urls.add(c[10])) {
                    throw new IllegalStateException(where + "duplicate url " + c[10]);
                }
                Item item = new Item(c[0], Integer.parseInt(c[1]), c[2], c[3], subject, c[5], c[6], c[7], c[8],
                        c[9].isEmpty() ? 0 : Long.parseLong(c[9]), c[10]);
                if (!events.add(event(item))) {
                    throw new IllegalStateException(where + "two files are counted under the same name " + event(item));
                }
                list.add(item);
            }
        } catch (IOException e) {
            throw new UncheckedIOException("Cannot read " + DATA, e);
        }
        return list;
    }

    private List<Item> select(Predicate<Item> filter) {
        return items.stream().filter(filter).toList();
    }

    private static boolean hasPage(ExamSubject subject) {
        return DZI_GROUPS.values().stream().anyMatch(keys -> keys.contains(subject.key()));
    }

    /** Изпитните материали (в основните таблици); останалите са в "Модели и примерни задачи". */
    private static boolean isExam(Item i) {
        return Set.of(EXAM, KEY, AUDIO, RESOURCES).contains(i.kind());
    }

    // ── API ─────────────────────────────────────────────────────────────────

    /** api/v1/tests.json - целият списък, по реда на CSV-то. */
    private void writeApi() throws IOException {
        JsonObject root = new JsonObject();
        JsonObject subjects = new JsonObject();
        ExamSubject.ALL.stream().filter(s -> items.stream().anyMatch(i -> i.subject() == s))
                .forEach(s -> subjects.addProperty(s.key(), s.name()));
        root.add("subjects", subjects);

        JsonArray tests = new JsonArray();
        for (Item i : items) {
            JsonObject t = new JsonObject();
            t.addProperty("grade", Integer.parseInt(i.grade()));
            t.addProperty("year", i.year());
            t.addProperty("session", API_SESSIONS.get(i.session()));
            t.addProperty("kind", API_KINDS.get(i.kind()));
            t.addProperty("subject", i.subject().key());
            t.addProperty("level", orNull(i.level()));
            t.addProperty("form", orNull(i.form()));
            t.addProperty("variant", orNull(i.variant()));
            t.addProperty("hasAnswers", i.answers().isEmpty() ? null : i.answers().equals("да"));
            t.addProperty("bytes", i.bytes() == 0 ? null : i.bytes());
            t.addProperty("url", i.url());
            tests.add(t);
        }
        root.add("tests", tests);

        // Без HTML екраниране: "=" и "&" в адресите остават четими.
        Gson gson = new GsonBuilder().serializeNulls().disableHtmlEscaping().create();
        Files.writeString(Path.of(ProjectConfig.DOCS_API_V1_DIR, "tests.json"), gson.toJson(root) + "\n");
        System.out.println("Generated: tests.json (" + tests.size() + " files)");
    }

    private static String orNull(String value) {
        return value.isEmpty() ? null : value;
    }

    // ── Страниците ──────────────────────────────────────────────────────────

    private void generate() throws IOException {
        writeApi();
        int pages = 0;
        for (String grade : List.of("4", "7", "10")) {
            nvoPage(grade);
            pages++;
        }
        dziPage();
        pages++;
        for (ExamSubject s : ExamSubject.ALL) {
            if (hasPage(s)) {
                subjectPage(s);
                pages++;
            }
        }
        hubPage();
        pages++;
        System.out.println("TestsPageGenerator: docs/" + DIR + "/ (" + pages + " pages, " + items.size() + " files)");
    }

    private void nvoPage(String grade) throws IOException {
        List<Item> exams = select(i -> i.grade().equals(grade) && isExam(i));
        List<Item> extras = select(i -> i.grade().equals(grade) && !isExam(i));
        int latest = latest(exams);
        String range = range(exams);

        Map<String, Object> main = subjectTable("bel-i-matematika", "БЕЛ и математика", exams, List.of(BEL, MAT), grade);
        Map<String, Object> models = modelTable(extras, grade);
        Map<String, Object> samples = sampleTable(extras, grade);
        List<Map<String, Object>> blocks = switch (grade) {
            case "4" -> List.of(
                    block(List.of(main), List.of(subjectTable("drugi-predmeti", "Други предмети", exams,
                            List.of("Човекът и природата", "Човекът и обществото"), grade), models, samples)));
            case "7" -> List.of(
                    block(List.of(main), List.of(subjectTable("drugi-predmeti", "Други предмети", exams,
                            List.of("Природни науки и екология", "Обществени науки и гражданско образование"), grade), models)),
                    block(List.of(subjectTable("chuzhdi-ezici", "Чужди езици", exams, LANGUAGES, grade))),
                    block(List.of(samples)));
            default -> List.of(
                    block(List.of(main), List.of(languageLevels(exams, grade))),
                    block(List.of(models), List.of(samples)));
        };

        Map<String, Object> ctx = context(2, DIR + "/" + grade + "/", grade);
        ctx.put("title", "Тестове НВО " + grade + " клас - " + latest + " - БЕЛ и математика (PDF)");
        ctx.put("description", "Тестовете от НВО след " + grade + " клас от " + range
                + " г. по български език, математика и други предмети - връзки към файловете на МОН, с верните отговори.");
        ctx.put("heading", "Тестове от НВО след " + grade + " клас");
        ctx.put("eyebrow", range + " · " + tests(exams));
        ctx.put("crumbs", crumbs("../../", "Начало", "../", "Тестове"));
        ctx.put("current", grade + " клас");
        ctx.put("results", Map.of("href", "../../" + grade + "/", "text", "Резултати на училищата"));
        ctx.put("blocks", blocks);
        write(DIR + "/" + grade, "tests", ctx);
    }

    private void dziPage() throws IOException {
        List<Item> exams = select(i -> i.grade().equals("12") && isExam(i));
        String range = range(exams);

        List<Map<String, Object>> groups = new ArrayList<>();
        DZI_GROUPS.forEach((label, slugs) -> {
            List<Map<String, Object>> cards = new ArrayList<>();
            for (String slug : slugs) {
                ExamSubject s = ExamSubject.byKey(slug);
                List<Item> own = exams.stream().filter(i -> i.subject() == s).toList();
                cards.add(Map.of("slug", slug, "name", s.name(), "range", range(own), "count", tests(own)));
            }
            groups.add(Map.of("label", label, "cards", cards));
        });

        Map<String, Object> ctx = context(2, DIR + "/12/", "12");
        ctx.put("title", "Тестове от матурите (ДЗИ) - " + latest(exams) + " - по предмети (PDF)");
        ctx.put("description", "Тестовете от държавните зрелостни изпити от " + range
                + " г. по всички предмети, от майската и от августовската сесия - връзки към файловете на МОН.");
        ctx.put("heading", "Тестове от матурите след 12 клас");
        ctx.put("eyebrow", range + " · " + tests(exams));
        ctx.put("lead", "Изберете предмет, за да видите тестовете от всички години и от двете сесии. Връзките отварят файловете на сайта на МОН.");
        ctx.put("crumbs", crumbs("../../", "Начало", "../", "Тестове"));
        ctx.put("current", "12 клас");
        ctx.put("results", Map.of("href", "../../12/", "text", "Резултати на училищата"));
        ctx.put("groups", groups);
        write(DIR + "/12", "tests", ctx);
    }

    private void subjectPage(ExamSubject subject) throws IOException {
        List<Item> exams = select(i -> i.grade().equals("12") && i.subject() == subject && isExam(i));
        String range = range(exams);
        String inText = lower(subject.name());

        // Чуждите езици: от 2022 г. изпитът е по нива - отделна таблица; по-ранните години - като другите предмети.
        List<Item> byLevel = exams.stream().filter(i -> !i.level().isEmpty() && !isOptional(i)).toList();
        List<Item> plain = exams.stream().filter(i -> i.level().isEmpty()).toList();
        String context = "ДЗИ " + inText;
        Map<String, Object> extras = extrasTable(select(i -> i.grade().equals("12") && i.subject() == subject), context);
        List<Map<String, Object>> blocks = List.of(byLevel.isEmpty()
                ? block(List.of(sessionTable("izpiti", "Тестове по години", plain, context)), List.of(extras))
                : block(List.of(levelTable("po-niva", range(byLevel) + " - по нива", byLevel, context), extras),
                        List.of(sessionTable("izpiti", range(plain), plain, context))));

        List<Map<String, Object>> chips = new ArrayList<>();
        DZI_GROUPS.values().forEach(slugs -> slugs.forEach(slug -> ExamSubject.ALL.stream()
                .filter(s -> slug.equals(s.key()))
                .forEach(s -> chips.add(Map.of("slug", slug, "name", s.shortName(), "active", s == subject)))));

        Map<String, Object> ctx = context(3, DIR + "/12/" + subject.key() + "/", "12");
        ctx.put("title", "Матура по " + inText + " - " + range + " - тестове (PDF)");
        ctx.put("description", "Тестовете от матурата (ДЗИ) по " + inText + " от " + range
                + " г. - майска и августовска сесия, връзки към файловете на МОН.");
        ctx.put("heading", "Матура по " + inText);
        ctx.put("eyebrow", range + " · " + tests(exams));
        ctx.put("crumbs", crumbs("../../../", "Начало", "../../", "Тестове", "../", "12 клас"));
        ctx.put("current", subject.shortName());
        ctx.put("results", Map.of("href", "../../../12/", "text", "Резултати на училищата"));
        ctx.put("subjects", chips);
        ctx.put("blocks", blocks);
        write(DIR + "/12/" + subject.key(), "tests", ctx);
    }

    private void hubPage() throws IOException {
        List<Item> exams = select(TestsPageGenerator::isExam);
        List<Map<String, Object>> cards = new ArrayList<>();
        for (String grade : List.of("4", "7", "10", "12")) {
            boolean dzi = grade.equals("12");
            List<Item> own = exams.stream().filter(i -> i.grade().equals(grade)).toList();
            int latest = latest(own);
            List<Map<String, Object>> links = new ArrayList<>();
            for (String name : List.of(BEL, dzi ? TOP_CHOICE : MAT)) {
                String level = name.equals(TOP_CHOICE) ? TOP_CHOICE_LEVEL : "";
                String label = name.equals(BEL) ? "БЕЛ " : name.equals(MAT) ? "МАТ " : LANGUAGE_ABBR.get(name) + " " + level + " ";
                // Същият текст за брояча като на страницата на предмета.
                String counted = !level.isEmpty() ? "ДЗИ " + lower(name) + ", май " + latest + ": " + level
                        : (dzi ? "ДЗИ " + lower(name) + ", " + SESSIONS.get("май") + " " + latest
                                : "НВО " + grade + " клас, " + lower(name) + ", " + latest) + ": Тест";
                own.stream().filter(i -> i.year() == latest && i.kind().equals(EXAM) && i.subject().name().equals(name)
                                && i.level().equals(level) && i.form().isEmpty() && !i.session().equals("август"))
                        .findFirst()
                        .ifPresent(i -> links.add(Map.of("href", i.url(), "text", label + latest,
                                "hint", level.isEmpty() ? name : name + ", ниво " + level,
                                "event", event(i), "eventTitle", counted)));
            }
            Map<String, Object> card = new HashMap<>();
            card.put("grade", grade);
            card.put("title", (dzi ? "ДЗИ след " : "НВО след ") + grade + " клас");
            card.put("range", range(own));
            card.put("count", tests(own));
            card.put("links", links);
            card.put("all", dzi ? "Всички предмети" : "Всички години");
            cards.add(card);
        }
        List<Map<String, Object>> chips = new ArrayList<>();
        DZI_GROUPS.values().forEach(slugs -> slugs.forEach(slug -> ExamSubject.ALL.stream()
                .filter(s -> slug.equals(s.key()))
                .forEach(s -> chips.add(Map.of("slug", slug, "name", s.shortName())))));

        Map<String, Object> ctx = context(1, DIR + "/", "");
        ctx.put("title", "Тестове от НВО и матури (ДЗИ) - " + latest(exams) + " - всички години (PDF)");
        ctx.put("description", "Тестовете от НВО след 4, 7 и 10 клас и от матурите от " + range(exams)
                + " г. по години и предмети - връзки към файловете на МОН.");
        ctx.put("eyebrow", range(exams) + " · " + tests(exams));
        ctx.put("cards", cards);
        ctx.put("subjects", chips);
        write(DIR, "tests-hub", ctx);
    }

    // ── Таблиците ───────────────────────────────────────────────────────────
    //
    // Всеки вид тест има своя колона, а клетката е запълнена от плочките си (връзките към файловете):
    // така редовете са еднакви, независимо колко файла има за годината. Каквото е само за една-две
    // години (модули, ресурси, примерни задачи), е в отделна таблица, а не в клетките на изпитите.

    /** НВО: години по редове, предмети по колони. */
    private Map<String, Object> subjectTable(String id, String title, List<Item> exams, List<String> subjects, String grade) {
        List<Item> own = exams.stream().filter(i -> subjects.contains(i.subject().name())).toList();
        List<Map<String, Object>> rows = new ArrayList<>();
        TreeSet<Integer> years = years(own);
        for (int year = years.first(); year >= years.last(); year--) {
            int y = year;
            if (!years.contains(y)) {
                if (ProjectConfig.isNoExamYear(grade, y)) {
                    rows.add(Map.of("heads", List.of(head(String.valueOf(y))), "cells", List.of(),
                            "empty", Map.of("span", subjects.size(), "text", "Не е проведено")));
                }
                continue;
            }
            List<Map<String, Object>> cells = new ArrayList<>();
            for (String name : subjects) {
                cells.add(cell(own.stream().filter(i -> i.year() == y && i.subject().name().equals(name)).toList(),
                        i -> i.kind().equals(AUDIO) ? "Аудио" : named(i, "Тест"), "НВО " + grade + " клас, " + lower(name) + ", " + y));
            }
            rows.add(row(List.of(head(String.valueOf(y))), cells));
        }
        List<Map<String, Object>> columns = new ArrayList<>();
        for (String name : subjects) {
            ExamSubject s = subject(name);
            boolean language = LANGUAGES.contains(name);
            columns.add(column(language ? s.shortName() : name, language ? LANGUAGE_ABBR.get(name) : name.equals(BEL) ? "БЕЛ" : null));
        }
        return table(id, title, "Година", columns, rows, own);
    }

    /** НВО 10 клас, 2022 г.: езици по редове, нива по колони. */
    private Map<String, Object> languageLevels(List<Item> exams, String grade) {
        List<Item> own = exams.stream().filter(i -> !i.level().isEmpty()).toList();
        List<String> levels = levels(own);
        List<Map<String, Object>> rows = new ArrayList<>();
        for (String name : LANGUAGES) {
            for (String kind : List.of(EXAM, AUDIO)) {
                List<Item> inRow = own.stream().filter(i -> i.subject().name().equals(name) && i.kind().equals(kind)).toList();
                if (!inRow.isEmpty()) {
                    String text = subject(name).shortName() + (kind.equals(AUDIO) ? ", аудио" : "");
                    rows.add(row(List.of(head(text)), levelCells(inRow, levels, "НВО " + grade + " клас, " + lower(text) + ", " + range(own))));
                }
            }
        }
        Map<String, Object> t = table("chuzhdi-ezici", "Чужди езици - " + range(own), "Език",
                levels.stream().map(l -> column(l, null)).toList(), rows, own);
        t.put("wideHead", true);
        return t;
    }

    /** ДЗИ: години по редове; двете сесии и изпитите по желание - по колони. */
    private static Map<String, Object> sessionTable(String id, String title, List<Item> exams, String context) {
        // Модулите и ресурсите към задачите са в extrasTable.
        List<Item> own = exams.stream().filter(i -> i.kind().equals(EXAM) && !i.form().equals(MODULES)).toList();
        boolean optional = own.stream().anyMatch(TestsPageGenerator::isOptional);
        List<Map<String, Object>> rows = new ArrayList<>();
        for (int year : years(own)) {
            List<Item> inYear = own.stream().filter(i -> i.year() == year).toList();
            List<Map<String, Object>> cells = new ArrayList<>();
            for (String session : List.of("май", "август")) {
                cells.add(cell(inYear.stream().filter(i -> !isOptional(i) && i.session().equals(session)).toList(),
                        i -> named(i, "Тест"), context + ", " + SESSIONS.get(session) + " " + year));
            }
            if (optional) {
                List<Item> extra = inYear.stream().filter(TestsPageGenerator::isOptional).toList();
                boolean august = extra.stream().anyMatch(i -> i.session().equals("август"));
                cells.add(cell(extra, i -> optionalText(i, august), context + ", по желание, " + year));
            }
            rows.add(row(List.of(head(String.valueOf(year))), cells));
        }
        List<Map<String, Object>> columns = new ArrayList<>();
        columns.add(column("Май - юни", null));
        columns.add(column("Август - септември", "Авг. - септ."));
        if (optional) {
            columns.add(column("По желание", null));
        }
        return table(id, title, "Година", columns, rows, own);
    }

    /** Надписът на тест по желание: ООП / ПП, а месецът - само когато за годината има и августовски. */
    private static String optionalText(Item i, boolean august) {
        String text = ((august ? capital(i.session()) : "") + " " + track(i)).strip();
        return text.isEmpty() ? "Тест" : text;
    }

    /** ДЗИ по чужд език от 2022 г.: по един ред за сесия, нивата - по колони (по желание - в extrasTable). */
    private static Map<String, Object> levelTable(String id, String title, List<Item> own, String context) {
        List<String> levels = levels(own);
        List<Map<String, Object>> rows = new ArrayList<>();
        for (int year : years(own)) {
            List<Map<String, Object>> inYear = new ArrayList<>();
            for (String session : List.of("май", "август")) {
                List<Item> exam = own.stream().filter(i -> i.year() == year && i.session().equals(session)).toList();
                if (!exam.isEmpty()) {
                    inYear.add(row(List.of(head(capital(session))), levelCells(exam, levels, context + ", " + session + " " + year)));
                }
            }
            rows.addAll(underYear(year, inYear));
        }
        Map<String, Object> t = table(id, title, "Година", levels.stream().map(l -> column(l, null)).toList(), rows, own);
        t.put("secondHead", "Сесия");
        return t;
    }

    /** Слага годината пред редовете - една клетка за всичките. */
    private static List<Map<String, Object>> underYear(int year, List<Map<String, Object>> rows) {
        for (int k = 0; k < rows.size(); k++) {
            Map<String, Object> r = rows.get(k);
            if (k > 0) {
                r.put("continued", true);
                continue;
            }
            Map<String, Object> yearHead = head(String.valueOf(year));
            if (rows.size() > 1) {
                yearHead.put("rowspan", rows.size());
            }
            List<Map<String, Object>> heads = new ArrayList<>(List.of(yearHead));
            heads.addAll(heads(r));
            r.put("heads", heads);
        }
        return rows;
    }

    private static List<Map<String, Object>> levelCells(List<Item> own, List<String> levels, String context) {
        List<Map<String, Object>> cells = new ArrayList<>();
        for (String level : levels) {
            cells.add(cell(own.stream().filter(i -> i.level().equals(level)).toList(), Item::level, context));
        }
        return cells;
    }

    /** Моделите на НВО: години по редове, предмети по колони. */
    private Map<String, Object> modelTable(List<Item> extras, String grade) {
        List<Item> own = extras.stream().filter(i -> i.kind().equals(MODEL)).toList();
        List<ExamSubject> subjects = ExamSubject.ALL.stream().filter(s -> own.stream().anyMatch(i -> i.subject() == s)).toList();
        List<Map<String, Object>> rows = new ArrayList<>();
        for (int year : years(own)) {
            List<Map<String, Object>> cells = new ArrayList<>();
            for (ExamSubject s : subjects) {
                cells.add(cell(own.stream().filter(i -> i.year() == year && i.subject() == s).toList(),
                        i -> named(i, "Модел"), "НВО " + grade + " клас, " + lower(s.name()) + ", " + year));
            }
            rows.add(row(List.of(head(String.valueOf(year))), cells));
        }
        return table("modeli", "Модели", "Година",
                subjects.stream().map(s -> column(soft(s.shortName()),
                        s.name().equals("Дигитални компетентности") ? "Дигит. комп." : s.name().equals(MAT) ? "МАТ" : null)).toList(), rows, own);
    }

    /** Примерните задачи и формулите към НВО: години по редове, в клетката - плочка за всеки предмет. */
    private Map<String, Object> sampleTable(List<Item> extras, String grade) {
        List<Item> own = extras.stream().filter(i -> !i.kind().equals(MODEL)).toList();
        List<Map<String, Object>> rows = new ArrayList<>();
        for (int year : years(own)) {
            rows.add(row(List.of(head(String.valueOf(year))), List.of(cell(own.stream().filter(i -> i.year() == year).toList(),
                    i -> i.kind().equals(REFERENCE) ? "Формули" : soft(i.subject().shortName()), "НВО " + grade + " клас, примерни задачи, " + year))));
        }
        Map<String, Object> t = table("primerni-zadachi", "Примерни задачи", "Година", List.of(column("Предмети", null)), rows, own);
        t.put("tiles", true);
        return t;
    }

    /** Другите материали към матурата по предмета: един ред за материал. */
    private static Map<String, Object> extrasTable(List<Item> own, String context) {
        Map<String, Predicate<Item>> kinds = new LinkedHashMap<>();
        kinds.put("По желание, май", i -> isOptionalLevel(i) && i.session().equals("май"));
        kinds.put("По желание, август", i -> isOptionalLevel(i) && i.session().equals("август"));
        kinds.put("Справочни материали", i -> i.kind().equals(REFERENCE));
        kinds.put("Примерни задачи", i -> i.kind().equals(SAMPLE) && !track(i).isEmpty());
        kinds.put("Файлове към задачите", i -> i.kind().equals(RESOURCES));
        kinds.put("По модули, август", i -> i.form().equals(MODULES));
        kinds.put("Пробен изпит", i -> i.kind().equals(TRIAL));
        kinds.put("Примерен тест", i -> i.kind().equals(SAMPLE) && track(i).isEmpty());
        List<Item> all = new ArrayList<>();
        List<Map<String, Object>> rows = new ArrayList<>();
        for (int year : years(own)) {
            List<Map<String, Object>> inYear = new ArrayList<>();
            kinds.forEach((label, filter) -> {
                List<Item> files = own.stream().filter(i -> i.year() == year).filter(filter).toList();
                if (!files.isEmpty()) {
                    all.addAll(files);
                    inYear.add(row(List.of(head(label)),
                            List.of(cell(files, TestsPageGenerator::extraText, context + ", " + lower(label) + ", " + year))));
                }
            });
            rows.addAll(underYear(year, inYear));
        }
        Map<String, Object> t = table("drugi-materiali", "Други материали", "Година", List.of(column("Файлове", null)), rows, all);
        t.put("secondHead", "Материал");
        t.put("pairs", true);
        return t;
    }

    private static String extraText(Item i) {
        return switch (i.kind()) {
            case KEY -> "Отговори";
            case RESOURCES -> ("Май " + track(i)).strip();
            case EXAM -> isOptionalLevel(i) ? track(i) + " " + i.level() : capital(i.variant());
            default -> !i.variant().isEmpty() ? capital(i.variant()) : !track(i).isEmpty() ? track(i) : "Тест";
        };
    }

    /** Меко пренасяне в дългата дума, за да не излиза от тесните плочки и заглавия. */
    private static String soft(String text) {
        return text.replace("компетентности", "компетент\u00ADности");
    }

    // Частите на таблицата за шаблона

    private static Map<String, Object> block(List<Map<String, Object>> tables) {
        return Map.of("columns", List.of(Map.of("tables", tables)));
    }

    /** Две колони с таблици една до друга на компютър (на телефон - една под друга). */
    private static Map<String, Object> block(List<Map<String, Object>> left, List<Map<String, Object>> right) {
        return Map.of("split", true, "columns", List.of(Map.of("tables", left), Map.of("tables", right)));
    }

    private static Map<String, Object> table(String id, String title, String firstHead, List<Map<String, Object>> columns,
                                             List<Map<String, Object>> rows, List<Item> files) {
        Map<String, Object> t = new HashMap<>();
        t.put("id", id);
        t.put("title", title);
        t.put("firstHead", firstHead);
        t.put("columns", columns);
        t.put("many", columns.size() > 2);
        t.put("dense", columns.size() > 3);
        t.put("wide", columns.size() > 4);
        t.put("rows", rows);
        t.put("notes", notes(files));
        return t;
    }

    private static Map<String, Object> column(String text, String shortText) {
        Map<String, Object> c = new HashMap<>();
        c.put("text", text);
        c.put("short", shortText);
        return c;
    }

    private static Map<String, Object> head(String text) {
        Map<String, Object> h = new HashMap<>();
        h.put("text", text);
        return h;
    }

    private static Map<String, Object> row(List<Map<String, Object>> heads, List<Map<String, Object>> cells) {
        Map<String, Object> r = new HashMap<>();
        r.put("heads", heads);
        r.put("cells", cells);
        return r;
    }

    @SuppressWarnings("unchecked")
    private static List<Map<String, Object>> heads(Map<String, Object> row) {
        return (List<Map<String, Object>>) row.get("heads");
    }

    private static Map<String, Object> cell(List<Item> own, Function<Item, String> text, String context) {
        List<Item> sorted = new ArrayList<>(own);
        sorted.sort(Comparator.comparingInt((Item i) -> ExamSubject.ALL.indexOf(i.subject()))
                .thenComparingInt(i -> i.session().equals("август") ? 1 : 0)
                .thenComparingInt(i -> FORMS.indexOf(i.form()))
                .thenComparingInt(i -> List.of(EXAM, MODEL, TRIAL, SAMPLE, REFERENCE, KEY, AUDIO, RESOURCES).indexOf(i.kind()))
                .thenComparing(Item::level)
                .thenComparing(i -> MONTHS.indexOf(i.variant()))
                .thenComparing(Item::variant));
        List<Map<String, Object>> links = new ArrayList<>();
        for (Item i : sorted) {
            String type = i.kind().equals(AUDIO) ? "SoundCloud" : isZip(i) ? "ZIP" : "PDF";
            Map<String, Object> l = new HashMap<>();
            l.put("href", i.url());
            l.put("text", text.apply(i) + (noKey(i) ? "*" : ""));
            l.put("info", i.bytes() > 0 ? type + ", " + size(i.bytes()) : type);
            l.put("size", i.bytes() > 0 ? size(i.bytes()) : null);
            l.put("context", context);
            l.put("event", event(i));
            l.put("eventTitle", context + ": " + text.apply(i).replace("\u00AD", ""));
            links.add(l);
        }
        return Map.of("links", links);
    }

    /**
     * Името, под което GoatCounter брои отварянето на файла: класът, предметът (ДЗИ), годината, сесията
     * (ДЗИ) и името на файла - testove/12/bel/2026-may/... Едно и също е на всички страници с връзката.
     */
    private static String event(Item i) {
        return DIR + "/" + i.grade() + "/" + (i.grade().equals("12") ? i.subject().key() + "/" : "") + i.year()
                + (i.session().equals("май") ? "-may" : i.session().equals("август") ? "-august" : "") + "/"
                + i.url().substring(i.url().lastIndexOf('/') + 1);
    }

    /** Уточнението на файла (23 май; Февруари), ако има такова, иначе общият надпис. */
    private static String named(Item i, String text) {
        return i.variant().isEmpty() ? text : capital(i.variant());
    }

    /** Бележките под таблицата: файловете без отговори и архивите. */
    private static List<String> notes(List<Item> files) {
        List<String> notes = new ArrayList<>();
        List<Item> noKey = files.stream().filter(TestsPageGenerator::noKey).toList();
        if (!noKey.isEmpty()) {
            notes.add("* Файловете от " + range(noKey) + " г. са без отговори");
        }
        if (files.stream().anyMatch(i -> !track(i).isEmpty())) {
            notes.add("ООП - общообразователна подготовка, ПП - профилирана подготовка");
        }
        List<String> zips = new ArrayList<>();
        for (int year : years(files)) {
            List<Item> inYear = files.stream().filter(i -> i.year() == year).toList();
            if (inYear.stream().allMatch(TestsPageGenerator::isZip)) {
                zips.add(year + " г.");
                continue;
            }
            for (String session : List.of("май", "август")) {
                List<Item> inSession = inYear.stream().filter(i -> i.session().equals(session)).toList();
                if (inSession.stream().anyMatch(TestsPageGenerator::isZip)) {
                    zips.add(SESSIONS.get(session) + " " + year + " г.");
                }
            }
        }
        if (!zips.isEmpty()) {
            notes.add("Файловете от " + String.join(" и ", zips) + " са архиви (ZIP)");
        }
        return notes;
    }

    private static boolean noKey(Item i) {
        return i.answers().equals("не") && !i.form().equals(MODULES);
    }

    private static boolean isZip(Item i) {
        return i.url().toLowerCase(Locale.ROOT).endsWith(".zip");
    }

    private static boolean isOptional(Item i) {
        return i.form().startsWith("по желание");
    }

    /** Изпит по желание по чужд език по нива (само 2022 г.). */
    private static boolean isOptionalLevel(Item i) {
        return isOptional(i) && !i.level().isEmpty();
    }

    /** ООП / ПП от вида на изпита ("по желание, ООП"), или празно. */
    private static String track(Item i) {
        return i.form().endsWith("ООП") ? "ООП" : i.form().endsWith("ПП") ? "ПП" : "";
    }

    private static List<String> levels(List<Item> own) {
        return own.stream().map(Item::level).distinct().sorted().toList();
    }

    private static ExamSubject subject(String name) {
        return ExamSubject.ALL.stream().filter(s -> s.name().equals(name)).findFirst().orElseThrow();
    }

    // ── Помощни ─────────────────────────────────────────────────────────────

    private static TreeSet<Integer> years(List<Item> own) {
        TreeSet<Integer> years = new TreeSet<>(Comparator.reverseOrder());
        own.forEach(i -> years.add(i.year()));
        return years;
    }

    private static int latest(List<Item> own) {
        return own.stream().mapToInt(Item::year).max().orElseThrow();
    }

    private static String range(List<Item> own) {
        int from = own.stream().mapToInt(Item::year).min().orElseThrow();
        int to = latest(own);
        return from == to ? String.valueOf(to) : from + "-" + to;
    }

    private static String tests(List<Item> own) {
        // Модулите на един изпит (август 2016 г.) са един тест.
        long n = own.stream().filter(i -> i.kind().equals(EXAM))
                .map(i -> i.form().equals(MODULES) ? i.year() + i.session() + i.subject().name() : i.url())
                .distinct().count();
        return n + (n == 1 ? " тест" : " теста");
    }

    private static String size(long bytes) {
        if (bytes <= 0) {
            return null;
        }
        return bytes < 1_000_000
                ? Math.max(1, Math.round(bytes / 1000.0)) + " KB"
                : String.format(Locale.ROOT, "%.1f MB", bytes / 1_000_000.0);
    }

    private static String lower(String text) {
        return text.substring(0, 1).toLowerCase(Locale.forLanguageTag("bg")) + text.substring(1);
    }

    private static String capital(String text) {
        return text.substring(0, 1).toUpperCase(Locale.forLanguageTag("bg")) + text.substring(1);
    }

    private static List<Map<String, Object>> crumbs(String... hrefAndText) {
        List<Map<String, Object>> list = new ArrayList<>();
        for (int i = 0; i < hrefAndText.length; i += 2) {
            list.add(Map.of("href", hrefAndText[i], "text", hrefAndText[i + 1]));
        }
        return list;
    }

    private static Map<String, Object> context(int depth, String path, String grade) {
        SiteLayout.Page page = new SiteLayout.Page(SiteLayout.rootFor(depth)).active(SiteLayout.TESTS);
        Map<String, Object> ctx = page.context();
        ctx.put("head", SiteLayout.head(page));
        ctx.put("header", SiteLayout.header(page));
        ctx.put("footer", SiteLayout.footer(page));
        ctx.put("siteUrl", ProjectConfig.SITE_BASE_URL);
        ctx.put("canonical", ProjectConfig.SITE_BASE_URL + path);
        List<Map<String, Object>> grades = new ArrayList<>();
        for (String g : List.of("4", "7", "10", "12")) {
            grades.add(Map.of("grade", g, "active", g.equals(grade), "href", "../".repeat(Math.max(0, depth - 1)) + g + "/"));
        }
        ctx.put("grades", grades);
        return ctx;
    }

    private void write(String dir, String template, Map<String, Object> ctx) throws IOException {
        Path target = docs.resolve(dir).resolve("index.html");
        Files.createDirectories(target.getParent());
        Files.writeString(target, SiteLayout.render(template, ctx), StandardCharsets.UTF_8);
    }
}
