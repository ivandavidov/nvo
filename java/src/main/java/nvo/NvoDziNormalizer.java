package nvo;

import com.opencsv.CSVParserBuilder;
import com.opencsv.CSVReader;
import com.opencsv.CSVReaderBuilder;
import com.opencsv.CSVWriter;
import com.opencsv.exceptions.CsvException;

import java.io.BufferedReader;
import java.io.FileWriter;
import java.io.IOException;
import java.io.StringWriter;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.StandardCopyOption;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.LinkedList;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

public class NvoDziNormalizer {
    private static final String BASE_DIR_MON = ProjectConfig.DATA_MON_DIR;
    private static final String BASE_DIR_NORMALIZED = ProjectConfig.DATA_NORMALIZED_DIR;

    public static void main(String... args) throws Exception {
        NvoDziNormalizer worker = new NvoDziNormalizer();
        worker.reformat("nvo-4-2018", ',', "", 2, 3, 4, 10, 9, 6, 5, 0, 0, 0, 0);
        worker.reformat("nvo-4-2019", ',', "", 2, 3, 4, 10, 9, 6, 5, 0, 0, 0, 0);
        worker.reformat("nvo-4-2021", ',', "ГР.", 2, 3, 4, 6, 8, 5, 7, 0, 0, 0, 0);
        worker.reformat("nvo-4-2022", ',', "ГР.", 2, 4, 3, 6, 8, 5, 7, 0, 0, 0, 0);
        worker.reformat("nvo-4-2023", ',', "ГР.", 2, 4, 3, 6, 8, 5, 7, 0, 0, 0, 0);
        worker.reformat("nvo-4-2024", ',', "ГР.", 2, 4, 3, 6, 8, 5, 7, 0, 0, 0, 0);
        worker.reformat("nvo-4-2025", ',', "ГР.", 2, 4, 3, 6, 8, 5, 7, 0, 0, 0, 0);
        worker.reformat("nvo-4-2026", ',', "ГР.", 2, 4, 3, 6, 8, 5, 7, 0, 0, 0, 0);
        worker.reformat("nvo-7-2018", ';', "ГР.", 2, 3, 4, 6, 8, 5, 7, 0, 0, 0, 0);
        worker.reformat("nvo-7-2019", ';', "ГР. ", 2, 3, 4, 6, 8, 5, 7, 0, 0, 0, 0);
        worker.reformat("nvo-7-2020", ';', "ГР.", 2, 3, 4, 6, 8, 5, 7, 0, 0, 0, 0);
        worker.reformat("nvo-7-2021", ',', "ГР.", 2, 4, 3, 6, 8, 5, 7, 0, 0, 0, 0);
        worker.reformat("nvo-7-2022", ';', "ГР.", 2, 4, 3, 6, 8, 5, 7, 0, 0, 0, 0);
        worker.reformat("nvo-7-2023", ',', "ГР.", 2, 4, 3, 6, 8, 5, 7, 0, 0, 0, 0);
        worker.reformat("nvo-7-2024", ',', "ГР.", 2, 4, 3, 6, 8, 5, 7, 0, 0, 0, 0);
        worker.reformat("nvo-7-2025", ',', "ГР.", 2, 4, 3, 6, 8, 5, 7, 0, 0, 0, 0);
        worker.reformat("nvo-7-2026", ',', "ГР.", 2, 4, 3, 6, 8, 5, 7, 0, 0, 0, 0);
        worker.reformat("nvo-10-2021", ',', "ГР.", 2, 4, 3, 6, 8, 5, 7, 0, 0, 0, 0);
        worker.reformat("nvo-10-2022", ';', "ГР.", 2, 4, 3, 6, 8, 5, 7, 0, 0, 0, 0);
        worker.reformat("nvo-10-2023", ',', "ГР.", 2, 4, 3, 6, 8, 5, 7, 0, 0, 0, 0);
        worker.reformat("nvo-10-2024", ',', "ГР.", 2, 4, 3, 6, 8, 5, 7, 0, 0, 0, 0);
        worker.reformat("nvo-10-2025", ',', "ГР.", 2, 4, 3, 6, 8, 5, 7, 0, 0, 0, 0);
        worker.reformat("nvo-10-2026", ',', "ГР.", 2, 4, 3, 6, 8, 5, 7, 0, 0, 0, 0);
        worker.reformat("dzi-2018", ',', "ГР.", 2, 3, 4, 6, 34, 5, 33, 0, 0, 0, 0);
        worker.reformat("dzi-2019", ',', "ГР.", 2, 3, 4, 6, -1, 5, -1, 8, 7, 32, 31);
        worker.reformat("dzi-2020", ',', "ГР.", 2, 3, 4, 6, 34, 5, 33, 0, 0, 0, 0);
        worker.reformat("dzi-2021", ',', "ГР.", 2, 3, 4, 6, 34, 5, 33, 0, 0, 0, 0);
        worker.reformat("dzi-2022", ',', "ГР.", 2, 4, 3, 6, -1, 5, -1, 8, 7, 70, 69);
        worker.reformat("dzi-2023", ',', "ГР.", 2, 4, 3, 6, -1, 5, -1, 8, 7, 74, 73);
        worker.reformat("dzi-2024", ',', "ГР.", 2, 4, 3, 6, -1, 5, -1, 8, 7, 74, 73);
        worker.reformat("dzi-2025", ',', "ГР.", 2, 4, 3, 6, -1, 5, -1, 8, 7, 74, 73);
        worker.reformat("dzi-2026", ',', "ГР.", 2, 4, 3, 6, -1, 5, -1, 8, 7, 74, 73);

        // Всички изпити от ДЗИ поотделно (само за API-то): кодът и името са на различно място до 2021 г. и след това.
        for (int year = 2018; year <= 2021; year++) {
            worker.reformatSubjects(year, ',', "ГР.", 2, 3, 4);
        }
        for (int year = 2022; year <= 2026; year++) {
            worker.reformatSubjects(year, ',', "ГР.", 2, 4, 3);
        }

        Files.copy(Path.of(BASE_DIR_NORMALIZED + "nvo-4-2019-normalized.csv"),
                Path.of(BASE_DIR_NORMALIZED + "nvo-4-2020-normalized.csv"),
                StandardCopyOption.REPLACE_EXISTING);
        Files.copy(Path.of(BASE_DIR_NORMALIZED + "nvo-10-2021-normalized.csv"),
                Path.of(BASE_DIR_NORMALIZED + "nvo-10-2020-normalized.csv"),
                StandardCopyOption.REPLACE_EXISTING);
    }

    private void reformat(String inputFileName,
                          char separator,
                          String cityPrefix,
                          int cityPos,
                          int codePos,
                          int namePos,
                          int belPos,
                          int matPos,
                          int belNumPos,
                          int matNumPos,
                          int firstSubjectPos,
                          int firstSubjectNumPos,
                          int lastSubjectPos,
                          int lastSubjectNumPos) throws Exception {
        List<String[]> lines = readCSV(inputFileName, separator);

        List<String[]> resultLines = new ArrayList<>();
        for(Cities.City city : Cities.ORDERED) {
            //System.out.println("*** " + inputFileName + " ||| " + city + " ***");
            resultLines.addAll(parseCity(lines, city.fullName(), cityPrefix, cityPos,
                codePos, namePos,
                belPos, matPos, belNumPos, matNumPos,
                firstSubjectPos, firstSubjectNumPos,
                lastSubjectPos, lastSubjectNumPos));
        }

        writeCSV(inputFileName, resultLines);
        System.out.println("Normalized data: " + inputFileName);
    }

    /**
     * ДЗИ по предмети: data/normalized/dzi-subjects-{year}-normalized.csv, един ред за всеки изпит на
     * всяко училище (само изпитите с ученици и успех). Училищата са същите като в dzi-{year}-normalized.csv.
     */
    private void reformatSubjects(int year, char separator, String cityPrefix, int cityPos, int codePos, int namePos)
            throws Exception {
        List<String[]> lines = readCSV("dzi-" + year, separator);
        Map<Integer, DziExam> columns = examColumns(lines, codePos);

        List<String[]> resultLines = new ArrayList<>();
        for(Cities.City city : Cities.ORDERED) {
            for(String[] line : lines) {
                if(!isInCity(line, city.fullName(), cityPrefix, cityPos, codePos, namePos)) {
                    continue;
                }
                columns.forEach((pos, exam) -> {
                    String students = line[pos].trim();
                    String score = line[pos + 1].trim().replace(',', '.');
                    // Без ученици или без въведен успех (0 или празно) - както при ДЗИ-2 в parseCity.
                    if(students.isEmpty() || Integer.parseInt(students) == 0
                            || score.isEmpty() || Double.parseDouble(score) == 0) {
                        return;
                    }
                    resultLines.add(new String[] {city.fullName(), canonicalCode(line[codePos]), cleanName(line[namePos]),
                            exam.key(), score, students});
                });
            }
        }

        String name = "dzi-subjects-" + year;
        writeCSV(name, new String[] {"Град", "Код", "Име", "Изпит", "Успех", "Ученици"}, resultLines);
        System.out.println("Normalized data: " + name + " (" + columns.size() + " изпита)");
    }

    /**
     * Колоните с броя ученици → изпитът (успехът е в следващата колона). Заглавието е на 1-3 реда, а в
     * 2023 г. името на предмета е само над първата от колоните му. Непознат предмет спира нормализирането.
     */
    private static Map<Integer, DziExam> examColumns(List<String[]> lines, int codePos) {
        int headerRows = 0;
        while(!canonicalCode(lines.get(headerRows)[codePos]).matches("\\d+")) {
            headerRows++;
        }

        Map<Integer, DziExam> columns = new LinkedHashMap<>();
        String subject = "";
        for(int pos = 5; pos + 1 < lines.get(0).length; pos += 2) {
            if(!lines.get(0)[pos].isBlank()) {
                subject = lines.get(0)[pos];
            }
            StringBuilder label = new StringBuilder(subject);
            StringBuilder next = new StringBuilder();
            for(int row = 0; row < headerRows; row++) {
                if(row > 0) {
                    label.append(' ').append(lines.get(row)[pos]);
                }
                next.append(lines.get(row)[pos + 1]).append(' ');
            }
            if(!label.toString().contains("Бр") || !next.toString().contains("Ср")) {
                throw new IllegalStateException("Очакват се колони \"брой\" и \"среден успех\", а са: " + label + " / " + next);
            }
            DziExam exam = DziExam.fromLabel(label.toString());
            if(exam != null && columns.containsValue(exam)) {
                throw new IllegalStateException("Две колони за " + exam.key() + ": " + label);
            }
            if(exam != null) {
                columns.put(pos, exam);
            }
        }
        return columns;
    }

    private void writeCSV(String outputFileName, List<String[]> resultLines) throws IOException {
        writeCSV(outputFileName, new String[] {"Град", "Код", "Име", "БЕЛ", "МАТ", "Уч. БЕЛ", "Уч. МАТ"}, resultLines);
    }

    private void writeCSV(String outputFileName, String[] header, List<String[]> resultLines) throws IOException {
        StringWriter writer = new StringWriter();
        CSVWriter csvWriter = new CSVWriter(writer);
        csvWriter.writeNext(header);
        csvWriter.writeAll(resultLines);
        String result = writer.toString();
        csvWriter.close();

        FileWriter fileWriter = new FileWriter(BASE_DIR_NORMALIZED + outputFileName + "-normalized.csv", false);
        fileWriter.write(result);
        fileWriter.close();
    }

    private List<String[]> readCSV(String inputFileName, char separator) throws IOException, CsvException {
        BufferedReader reader = Files.newBufferedReader(Path.of(BASE_DIR_MON + inputFileName + ".csv"));
        CSVReader csvReader = new CSVReaderBuilder(reader)
                .withCSVParser(new CSVParserBuilder()
                        .withSeparator(separator)
                        .build())
                .build();

        List<String[]> lines = csvReader.readAll();
        csvReader.close();

        return lines;
    }

    /**
     * Смени на код от МОН, потвърдени ръчно в регистъра на МОН: старият код → актуалният.
     * Историята на училището се обединява под актуалния код (старият профил пренасочва - вж.
     * SchoolPageGenerator.LEGACY_REDIRECTS), а линковете ?s= / ?school= със стария код се познават
     * от CODE_ALIASES в docs/js/core/model.js - трите места се допълват заедно. Добавяй само след потвърждение.
     */
    private static final Map<String, String> CODE_ALIASES = Map.of(
            "1000340", "1000005",   // ОУ "Иван Вазов", Кюстендил - потвърдено 2026-10-18
            "1002450", "1002451");  // ПГ, Бобов дол - само в ДЗИ 2019 (годината, която липсва на 1002451); няма го в регистъра на МОН (2026-10-25)

    /**
     * Училища в село, което носи името на някой от нашите градове. Във файловете за НВО 4 клас
     * 2018 и 2019 г. населеното място е без "с."/"гр.", затова без този списък училището попада
     * в едноименния град. Проверено в регистъра на МОН (2026-10-25).
     */
    private static final Set<String> VILLAGE_SCHOOLS = Set.of(
            "104004",   // СУ "Св. Паисий Хилендарски", с. Първомай, общ. Петрич - не гр. Първомай
            "201211",   // ОУ "Отец Паисий", с. Съединение, общ. Сунгурларе - не гр. Съединение
            "1203005",  // ОУ "Отец Паисий", с. Мадан, общ. Бойчиновци - не гр. Мадан
            "1702620",  // ОУ "Г. С. Раковски", с. Раковски, общ. Разград - не гр. Раковски
            "2100502",  // ОУ "Васил Левски", с. Средец, общ. Неделино - не гр. Средец
            "2304763",  // ОУ "Константин Костенечки", с. Костенец - не гр. Костенец
            "2306477",  // НУ "Отец Паисий", с. Гара Елин Пелин - не гр. Елин Пелин
            "2308778",  // ОУ "Стефан Стефанов", с. Гара Елин Пелин - не гр. Елин Пелин
            "2407135"); // НУ "Братя Жекови", с. Елхово, общ. Николаево - не гр. Елхово

    /**
     * Градове, които файловете на МОН записват като село ("С.КУКЛЕН", "С. КУКЛЕН"). За Куклен така е до
     * 2025 г. включително, а от 2026 г. е "ГР.КУКЛЕН" - общината и кодовете на двете му училища са същите.
     * Само за град, чието име не носи и друго село с училище във файловете (вж. VILLAGE_SCHOOLS).
     */
    private static final Set<String> TOWNS_AS_VILLAGES = Set.of("Куклен");

    /** Код във вида "800-08" - втората група е загубила нулите накрая (вж. canonicalCode). */
    private static final Pattern TRUNCATED_CODE = Pattern.compile("(\\d{3})-(\\d{1,2})");

    /**
     * Кодът на училището без интервалите и тиретата от файловете на МОН.
     *
     * Във файла за НВО 7 клас 2018 г. част от кодовете са записани като "800-08" или "100-2":
     * кодът е бил десетично число (800.080), което е загубило нулите накрая. Верният код е
     * 800080 - втората група се допълва с нули до 3 цифри. Пълните кодове ("1-000-340",
     * "800-082", "1 000 550") остават както са, само без разделителите. Накрая се прилагат
     * потвърдените смени на код (CODE_ALIASES).
     */
    static String canonicalCode(String raw) {
        String code = raw.replaceAll(" ", "");
        Matcher m = TRUNCATED_CODE.matcher(code);
        code = m.matches() ? m.group(1) + (m.group(2) + "00").substring(0, 3) : code.replace("-", "");
        return CODE_ALIASES.getOrDefault(code, code);
    }

    /** Дали училището от реда се показва към града: в самия град или частно училище в същата област. */
    private static boolean isInCity(String[] line, String city, String cityPrefix, int cityPos, int codePos, int namePos) {
        final String cityPrefixFinal = city.equals("София") ? "" : cityPrefix;
        final String cityFinal = city.equals("София") ? "София-град" : city;
        final int cityPosFinal = city.equals("София") ? 0 : cityPos;

        boolean writtenAsVillage = TOWNS_AS_VILLAGES.contains(city)
                && line[cityPos].replace(" ", "").equalsIgnoreCase("С." + city);

        if(!writtenAsVillage && !line[cityPosFinal].equalsIgnoreCase(cityPrefixFinal + cityFinal)) {
            // Check if this is the wrong county or if this is not a private school
            if(!line[0].toUpperCase().contains(city.toUpperCase()) || (
                                                    !line[namePos].toUpperCase().contains("ЧАСТН")
                                                 && !line[namePos].toUpperCase().contains("ЧНУ")
                                                 && !line[namePos].toUpperCase().contains("ЧОУ")
                                                 && !line[namePos].toUpperCase().contains("ЧСУ")
                                                 )
            ) {
                return false;
            }
        }

        return !VILLAGE_SCHOOLS.contains(canonicalCode(line[codePos]));
    }

    private static String cleanName(String name) {
        return name.replaceAll("\"", "").replaceAll("\\s+", " ");
    }

    private List<String[]> parseCity(List<String[]> lines, String city, String cityPrefix, int cityPos,
                                     int codePos, int namePos,
                                     int belPos, int matPos, int belNumPos, int matNumPos,
                                     int firstSubjectPos, int firstSubjectNumPos,
                                     int lastSubjectPos, int lastSubjectNumPos) {
        List<String[]> schools = new LinkedList<>();
        for(String[] line : lines) {
            if(!isInCity(line, city, cityPrefix, cityPos, codePos, namePos)) {
                continue;
            }

            double calculatedMat = 0.0d;
            int calculatedAttendees = 0;

            if(matPos < 0) {
                double subjectsSum = 0.0d;
                int counter = 0;

                while(firstSubjectPos + counter <= lastSubjectPos) {
                    String firstSubject = line[firstSubjectPos + counter];
                    String attendeesStr = line[firstSubjectNumPos + counter];

                    if(firstSubject.trim().equals("")) {
                        firstSubject = "0.000";
                    }

                    if(attendeesStr.trim().equals("")) {
                        attendeesStr = "0";
                    }

                    double subject = Double.parseDouble(firstSubject.replace(',', '.'));
                    int attendees = Integer.parseInt(attendeesStr);

                    // Ученици без въведен успех (0 или празно, напр. ДИППК на 130 СУ за 2025 г.) не са оценка 0 -
                    // най-ниската оценка на ДЗИ е 2. Не влизат нито в средния успех, нито в броя.
                    if(subject > 0) {
                        subjectsSum += subject * attendees;
                        calculatedAttendees += attendees;
                    } else if(attendees > 0) {
                        System.out.println("  ДЗИ-2 без успех във файла: " + canonicalCode(line[codePos]) + " ("
                                + city + "), " + attendees + " уч. - не се смятат");
                    }

                    counter += 2;
                }

                if(calculatedAttendees > 0) {
                    calculatedMat = subjectsSum / calculatedAttendees;
                }
            }

            String[] school = new String[7];

            school[0] = city;
            school[1] = canonicalCode(line[codePos]);
            school[2] = cleanName(line[namePos]);
            school[3] = line[belPos].replace(',', '.');

            school[4] = matPos < 0 ? "" + (Math.floor(calculatedMat * 1000) / 1000) : line[matPos].replace(',', '.');
            school[5] = line[belNumPos].replaceAll("\"", "");
            school[6] = matNumPos < 0 ? "" + calculatedAttendees : line[matNumPos].replaceAll("\"", "");

            for(int i = 3; i <= 6; i++) {
                if(school[i].equals("")) {
                    school[i] = "0";
                }
            }

            if(!school[3].equals("") || !school[4].equals("")) {
                schools.add(school);
            }
        }

        return schools;

//        return lines.stream()
//                .filter(line -> (line[cityPosFinal]).equalsIgnoreCase(cityPrefixFinal + cityFinal))
//                .map(line -> new String[] {
//                        city,
//                        line[codePos].replaceAll(" ", "").replaceAll("-", ""),
//                        line[namePos].replaceAll("\"", "")
//                            .replaceAll("\\s+", " "),
//                        line[belPos].replace(',', '.'),
//                        matPos < 0 ? "0.000" : line[matPos].replace(',', '.'),
//                        line[belNumPos].replaceAll("\"", ""),
//                        matNumPos < 0 ? "0" :line[matNumPos].replaceAll("\"", "")
//
//                })
//                .collect(Collectors.toList());
    }
}
