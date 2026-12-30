package nvo;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * Един изпит от файловете за ДЗИ (двойка колони "брой" и "среден успех"): предмет, при чуждите езици
 * от 2022 г. насам - и ниво, или държавен изпит за професионална квалификация (ДИППК).
 *
 * <p>Означенията на предметите се различават по години (ИЦ, ИСТ, Ист), затова {@link #fromLabel} ги
 * свежда до един ключ, а непознато означение спира нормализирането - нов предмет или нов формат на
 * файла се вижда веднага. Частите на ДИППК остават с означенията на МОН ("ДИППК-Д.Пр"): файловете не
 * ги обясняват, а тези от 2022 г. са други и не се свързват с по-късните.</p>
 *
 * @param key     ключът в data/normalized/dzi-subjects-{year}-normalized.csv и в API-то: "angliyski-b1-1"
 * @param subject ключът на предмета ({@link ExamSubject}) или "dippk"
 * @param name    името на предмета или означението на МОН за частта на ДИППК
 * @param level   "B1", "B1.1", "B2" (само чуждите езици от 2022 г. насам) или null
 */
public record DziExam(String key, String subject, String name, String level) {

    private static final String DIPPK = "dippk";

    /** Означенията на МОН (главни букви) → ключът на предмета. */
    private static final Map<String, String> SUBJECTS = Map.ofEntries(
            Map.entry("БЕЛ", "bel"),
            Map.entry("МАТ", "matematika"),
            Map.entry("ИЦ", "istoriya"), Map.entry("ИСТ", "istoriya"),
            Map.entry("ФА", "fizika"),
            Map.entry("ГИ", "geografiya"), Map.entry("ГЕО", "geografiya"),
            Map.entry("ХООС", "himiya"),
            Map.entry("ФИЛ", "filosofiya"),
            Map.entry("БЗО", "biologiya"),
            Map.entry("ИНФ", "informatika"),
            Map.entry("ИТ", "it"),
            Map.entry("МУЗ", "muzika"),
            Map.entry("ИИ", "izobrazitelno-izkustvo"),
            Map.entry("ПР", "predpriemachestvo"),
            Map.entry("АЕ", "angliyski"),
            Map.entry("РЕ", "ruski"),
            Map.entry("НЕ", "nemski"),
            Map.entry("ИСПЕ", "ispanski"), Map.entry("ИЕ", "ispanski"), Map.entry("ИСЕ", "ispanski"),
            Map.entry("ФРЕ", "frenski"), Map.entry("ФЕ", "frenski"),
            Map.entry("ИТЕ", "italianski"));

    private static final List<String> LANGUAGES = List.of("angliyski", "nemski", "frenski", "ispanski", "italianski", "ruski");
    private static final List<String> LEVELS = List.of("B1", "B1.1", "B2");

    /** Частите на ДИППК: означението на МОН → ключът. "ДИППК" и "ДИППК-Пр" са само в 2022 г. */
    private static final Map<String, String> DIPPK_PARTS = new LinkedHashMap<>();

    static {
        DIPPK_PARTS.put("ДИППК", DIPPK + "-2022");
        DIPPK_PARTS.put("ДИППК-Пр", DIPPK + "-pr-2022");
        DIPPK_PARTS.put("ДИППК-п.р", DIPPK + "-p-r");
        DIPPK_PARTS.put("ДИППК-тест", DIPPK + "-test");
        DIPPK_PARTS.put("ДИППК-Д.Пр", DIPPK + "-d-pr");
        DIPPK_PARTS.put("ДИППК-пр.", DIPPK + "-pr");
    }

    /** Всички изпити по реда, в който се изброяват: предметите, езиците с нивата им, ДИППК. */
    public static final Map<String, DziExam> ALL = new LinkedHashMap<>();

    static {
        List<DziExam> exams = new ArrayList<>();
        for (ExamSubject s : ExamSubject.ALL) {
            if (!SUBJECTS.containsValue(s.key())) {
                continue;
            }
            exams.add(new DziExam(s.key(), s.key(), s.name(), null));
            if (LANGUAGES.contains(s.key())) {
                LEVELS.forEach(level -> exams.add(new DziExam(levelKey(s.key(), level), s.key(), s.name(), level)));
            }
        }
        DIPPK_PARTS.forEach((label, key) -> exams.add(new DziExam(key, DIPPK, label, null)));
        exams.forEach(e -> ALL.put(e.key(), e));
    }

    private static final Pattern LEVEL = Pattern.compile("(.+?) ([BВ][12](?:\\.1)?)-З");

    /**
     * Изпитът по надписа на колоната с броя ученици, напр. "МАТ Брой", "Бр. АЕ(ПП) B1.1-З" или
     * "ДИППК-п.р З Бр."; null за сборните колони ("2ДЗИ", "общо"), които не са изпит.
     */
    static DziExam fromLabel(String label) {
        String text = label.replaceAll("Брой|Бр\\.", " ").replaceAll("\\((ООП|ПП)\\)", " ").replaceAll("\\s+", " ").trim();
        if (text.equals("2ДЗИ") || text.equals("общо")) {
            return null;
        }
        String level = null;
        Matcher m = LEVEL.matcher(text);
        if (m.matches()) {
            text = m.group(1);
            level = m.group(2).replace('В', 'B');
        } else if (text.endsWith(" З")) {
            text = text.substring(0, text.length() - 2);
        }
        String key = DIPPK_PARTS.get(text);
        if (key == null) {
            String subject = SUBJECTS.get(text.toUpperCase());
            key = subject == null || level == null ? subject : levelKey(subject, level);
        }
        DziExam exam = key == null ? null : ALL.get(key);
        if (exam == null) {
            throw new IllegalStateException("Непознат изпит във файла за ДЗИ: \"" + label + "\" - добавете го в DziExam");
        }
        return exam;
    }

    private static String levelKey(String subject, String level) {
        return subject + "-" + level.toLowerCase().replace('.', '-');
    }
}
