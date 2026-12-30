package nvo;

import com.opencsv.CSVReader;
import com.opencsv.exceptions.CsvException;

import java.io.FileReader;
import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import java.util.stream.Stream;

/**
 * Проверка на стойностите в data/normalized/ (пуска се от all.sh след нормализирането, преди да се
 * генерира каквото и да е в docs/). Кодовете на училищата проверява {@link CodeCheck}.
 *
 * <ul>
 *   <li>ГРЕШКА (спира all.sh): невъзможна стойност - среден успех извън скалата на изпита, успех без
 *       ученици, бал извън 30-500, общ минимум над общия максимум, стойност, която не е число.</li>
 *   <li>ВНИМАНИЕ (само се изброява): възможна, но съмнителна стойност - НВО с ученици и среден
 *       резултат 0, липсващ общ минимум или максимум, общ бал, който не съвпада с баловете по пол.</li>
 * </ul>
 *
 * Прегледан случай, който остава така в данните, се описва в {@link #REVIEWED} с причината.
 *
 * Usage: java -cp nvo-v2.jar nvo.ValueCheck
 */
public final class ValueCheck {

    private static final Pattern EXAM_FILE = Pattern.compile("(?:nvo-(\\d+)|dzi)-\\d{4}(?:-[a-z]+)?-normalized\\.csv");
    private static final Pattern SUBJECTS_FILE = Pattern.compile("dzi-subjects-\\d{4}-normalized\\.csv");
    private static final Pattern RUO_FILE = Pattern.compile("ruo-[a-z-]+-\\d{4}-normalized\\.csv");

    /** Най-ниският и най-високият възможен бал (същото като MIN_BAL и MAX_BAL в docs/js/core/bal.js). */
    private static final double MIN_BAL = 30;
    private static final double MAX_BAL = 500;

    /** Някои РУО закръгляват баловете по пол до цяло число - разлика до 1 точка не е съмнителна. */
    private static final double ROUNDING = 1;

    private static final String[] GENDERS = {"момчета", "момичета"};

    /**
     * Прегледани случаи: ключ (файл без "-normalized.csv" | код на училище | код на паралелка |
     * класиране; за изпитите - файл | код на училище) → защо остава така.
     */
    private static final Map<String, String> REVIEWED = Map.of(
            "ruo-shumen-2023|2700031|1842|3", "минимум 169.3 и максимум 169.25 - закръгляне във файла на РУО");

    private final Set<String> errors = new LinkedHashSet<>();
    private final Set<String> warnings = new LinkedHashSet<>();
    private final Set<String> reviewed = new LinkedHashSet<>();

    private ValueCheck() {
    }

    public static void main(String[] args) throws IOException, CsvException {
        ValueCheck check = new ValueCheck();
        List<Path> files;
        try (Stream<Path> stream = Files.list(Path.of(ProjectConfig.DATA_NORMALIZED_DIR))) {
            files = stream.sorted().toList();
        }
        for (Path file : files) {
            String name = file.getFileName().toString();
            Matcher exam = EXAM_FILE.matcher(name);
            if (exam.matches()) {
                check.checkExam(file, exam.group(1) == null ? "12" : exam.group(1));
            } else if (SUBJECTS_FILE.matcher(name).matches()) {
                check.checkSubjects(file);
            } else if (RUO_FILE.matcher(name).matches()) {
                check.checkRuo(file);
            }
        }

        check.warnings.forEach(w -> System.out.println("ValueCheck ВНИМАНИЕ " + w));
        check.errors.forEach(e -> System.err.println("ValueCheck ГРЕШКА " + e));
        System.out.println("ValueCheck: " + check.errors.size() + " грешки, " + check.warnings.size()
                + " за преглед, " + check.reviewed.size() + " прегледани");
        if (!check.errors.isEmpty()) {
            System.exit(1);
        }
    }

    /** Град, Код, Име, БЕЛ, МАТ, Уч. БЕЛ, Уч. МАТ. */
    private void checkExam(Path file, String grade) throws IOException, CsvException {
        double min = 0;
        double max = 0;
        for (String[] g : ProjectConfig.GRADES) {
            if (g[0].equals(grade)) {
                min = Double.parseDouble(g[2]);
                max = Double.parseDouble(g[3]);
            }
        }
        String source = source(file);
        String[] subjects = {"БЕЛ", grade.equals("12") ? "ДЗИ-2" : "МАТ"};
        for (String[] row : read(file)) {
            // Редовете на РУО са обобщения за областта, не училища (както в CodeCheck).
            if (row.length > 2 && (row[2].startsWith("РУО") || row[2].startsWith("Регионално управление на образованието"))) {
                continue;
            }
            String key = source + "|" + (row.length > 1 ? row[1] : "");
            String where = source + ": " + String.join(", ", List.of(row).subList(0, Math.min(3, row.length)));
            double[] v = numbers(row, 3, 7);
            if (v == null) {
                report(errors, key, where + " - липсва колона или стойност не е число");
                continue;
            }
            for (int i = 0; i < 2; i++) {
                double score = v[i];
                double students = v[i + 2];
                String what = where + " - " + subjects[i] + " " + row[3 + i] + " с " + row[5 + i] + " уч.";
                if (students < 0 || students != Math.rint(students)) {
                    report(errors, key, what + " (невъзможен брой ученици)");
                } else if (students == 0 && score != 0) {
                    report(errors, key, what + " (резултат без ученици)");
                } else if (students > 0 && (score < min || score > max)) {
                    report(errors, key, what + " (извън скалата " + range(min, max) + ")");
                } else if (students > 0 && score == 0) {
                    report(warnings, key, what + " (сайтът го приема за липсващ резултат)");
                }
            }
        }
    }

    /** Град, Код, Име, Изпит, Успех, Ученици - ДЗИ по предмети, само изпитите с ученици и успех. */
    private void checkSubjects(Path file) throws IOException, CsvException {
        String source = source(file);
        for (String[] row : read(file)) {
            String where = source + ": " + String.join(", ", row);
            String key = source + "|" + (row.length > 1 ? row[1] : "");
            double[] v = numbers(row, 4, 6);
            if (v == null) {
                report(errors, key, where + " - липсва колона или стойност не е число");
            } else if (!DziExam.ALL.containsKey(row[3])) {
                report(errors, key, where + " - непознат изпит");
            } else if (v[0] < 2 || v[0] > 6) {
                report(errors, key, where + " - извън скалата " + range(2, 6));
            } else if (v[1] < 1 || v[1] != Math.rint(v[1])) {
                report(errors, key, where + " - невъзможен брой ученици");
            }
        }
    }

    /**
     * year, klasirane, school_code, school_name, profile_code, profile_name, после минимален бал
     * (общо, момчета, момичета) и максимален бал (общо, момчета, момичета); 0 - няма данни.
     */
    private void checkRuo(Path file) throws IOException, CsvException {
        String source = source(file);
        for (String[] row : read(file)) {
            double[] v = numbers(row, 6, 12);
            if (v == null) {
                report(errors, source, source + ": " + String.join(", ", row) + " - липсва колона или стойност не е число");
                continue;
            }
            String key = source + "|" + row[2] + "|" + row[4] + "|" + row[1];
            String where = source + ", класиране " + row[1] + ": " + row[2] + " " + row[3] + ", " + row[4] + " " + row[5]
                    + " - мин. " + String.join("/", row[6], row[7], row[8])
                    + ", макс. " + String.join("/", row[9], row[10], row[11]) + " (общо/момчета/момичета)";
            for (double bal : v) {
                if (bal != 0 && (bal < MIN_BAL || bal > MAX_BAL)) {
                    report(errors, key, where + ": бал извън " + range(MIN_BAL, MAX_BAL));
                    break;
                }
            }
            double min = v[0];
            double max = v[3];
            if (min > 0 && max > 0 && min > max) {
                report(errors, key, where + ": общият минимум е над общия максимум");
            }

            boolean anyGender = v[1] > 0 || v[2] > 0 || v[4] > 0 || v[5] > 0;
            if ((min > 0) != (max > 0) || (min == 0 && anyGender)) {
                report(warnings, key, where + ": липсва общ минимум или максимум");
                continue;
            }
            for (int i = 1; i <= 2; i++) {
                if (v[i] > 0 && v[i + 3] > 0 && v[i] - v[i + 3] > ROUNDING) {
                    report(warnings, key, where + ": минимумът е над максимума (" + GENDERS[i - 1] + ")");
                }
            }
            if (differs(min, smallest(v[1], v[2])) || differs(max, Math.max(v[4], v[5]))) {
                report(warnings, key, where + ": общият бал не съвпада с баловете по пол");
            }
        }
    }

    /** Разлика над закръглянето; без данни по пол (0) няма с какво да се сравни. */
    private static boolean differs(double total, double byGender) {
        return byGender > 0 && Math.abs(total - byGender) > ROUNDING;
    }

    /** По-малкото от двете, като 0 значи "няма данни". */
    private static double smallest(double a, double b) {
        return a == 0 || b == 0 ? Math.max(a, b) : Math.min(a, b);
    }

    private void report(Set<String> target, String key, String message) {
        if (REVIEWED.containsKey(key)) {
            reviewed.add(key);
        } else {
            target.add(message);
        }
    }

    private static String range(double min, double max) {
        return (int) min + "-" + (int) max;
    }

    private static String source(Path file) {
        return file.getFileName().toString().replace("-normalized.csv", "");
    }

    /** Редовете без заглавния. */
    private static List<String[]> read(Path file) throws IOException, CsvException {
        try (CSVReader reader = new CSVReader(new FileReader(file.toFile()))) {
            List<String[]> rows = reader.readAll();
            return rows.subList(Math.min(1, rows.size()), rows.size());
        }
    }

    /** Колоните from..to-1 като числа или null, ако редът е по-къс или някоя не е число. */
    private static double[] numbers(String[] row, int from, int to) {
        if (row.length < to) {
            return null;
        }
        double[] values = new double[to - from];
        try {
            for (int i = from; i < to; i++) {
                values[i - from] = Double.parseDouble(row[i].trim());
            }
        } catch (NumberFormatException e) {
            return null;
        }
        return values;
    }
}
