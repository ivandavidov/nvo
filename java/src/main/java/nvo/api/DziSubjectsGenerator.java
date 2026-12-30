package nvo.api;

import com.google.gson.Gson;
import com.google.gson.JsonArray;
import com.google.gson.JsonNull;
import com.google.gson.JsonObject;
import com.opencsv.CSVReader;

import nvo.Cities;
import nvo.DziExam;
import nvo.School;
import nvo.SchoolType;

import java.nio.file.Files;
import java.nio.file.Path;
import java.util.HashMap;
import java.util.Map;
import java.util.TreeMap;
import java.util.TreeSet;

import static nvo.api.GeneratorUtils.*;
import static nvo.api.JsonGenerator.*;

/**
 * Резултатите от ДЗИ по предмети от data/normalized/dzi-subjects-{year}-normalized.csv:
 * {@code 12/subjects.json} (всички училища) и {@code grades.12.subjects} в {@code schools/{code}.json}.
 * Само в API-то - сайтът показва БЕЛ и общия среден успех от втория изпит.
 */
final class DziSubjectsGenerator {

    static final String GRADE = "12";

    /** Един изпит в едно училище, по години (като yearsRange). */
    private record Series(Double[] score, Integer[] students) {
    }

    /** Училище: името от файла на МОН и изпитите му. */
    private static final class SchoolSubjects {
        private String csvName;
        private final Map<String, Series> exams = new HashMap<>();
    }

    /** град (пълното име) → код → изпитите. */
    private final Map<String, Map<String, SchoolSubjects>> cities = new HashMap<>();
    /** изпит → годините с резултати в някое от училищата. */
    private final Map<String, TreeSet<Integer>> yearsByExam = new HashMap<>();

    static DziSubjectsGenerator read() throws Exception {
        DziSubjectsGenerator data = new DziSubjectsGenerator();
        int numYears = numYearsForGrade(GRADE);
        for (int i = 0; i < numYears; i++) {
            Path file = Path.of(NORMALIZED_PATH, "dzi-subjects-" + (FIRST_YEAR + i) + "-normalized.csv");
            try (CSVReader reader = new CSVReader(Files.newBufferedReader(file))) {
                reader.skip(1);
                for (String[] row : reader) {
                    data.add(row, i, numYears);
                }
            }
        }
        return data;
    }

    private void add(String[] row, int yearIndex, int numYears) {
        // Обобщенията на РУО не са училища (както в GradeDataGenerator.parseGrade).
        if (row[2].startsWith("РУО") || row[2].startsWith("Регионално управление на образованието")) {
            return;
        }
        SchoolSubjects school = cities.computeIfAbsent(row[0], k -> new HashMap<>())
                .computeIfAbsent(row[1], k -> new SchoolSubjects());
        school.csvName = row[2];
        Series series = school.exams.computeIfAbsent(row[3], k -> new Series(new Double[numYears], new Integer[numYears]));
        series.score()[yearIndex] = Double.valueOf(row[4]);
        series.students()[yearIndex] = Integer.valueOf(row[5]);
        yearsByExam.computeIfAbsent(row[3], k -> new TreeSet<>()).add(FIRST_YEAR + yearIndex);
    }

    /** Изпитите на едно училище: ключ → {score, students}; празен обект, ако няма резултати. */
    JsonObject subjects(String cityFullName, String code) {
        SchoolSubjects school = cities.getOrDefault(cityFullName, Map.of()).get(code);
        return school == null ? new JsonObject() : toJson(school);
    }

    private static JsonObject toJson(SchoolSubjects school) {
        JsonObject out = new JsonObject();
        for (String key : DziExam.ALL.keySet()) {
            Series series = school.exams.get(key);
            if (series != null) {
                JsonObject exam = new JsonObject();
                exam.add("score", toDoubleArray(series.score()));
                exam.add("students", toIntArray(series.students()));
                out.add(key, exam);
            }
        }
        return out;
    }

    /** 12/subjects.json - след GradeDataGenerator, който изчиства папката 12/. */
    void generate(Gson gson) throws Exception {
        JsonObject root = new JsonObject();
        root.addProperty("grade", Integer.parseInt(GRADE));
        root.add("yearsRange", buildYearsRange(lastYearForGrade(GRADE)));

        JsonObject subjects = new JsonObject();
        for (DziExam exam : DziExam.ALL.values()) {
            if (!yearsByExam.containsKey(exam.key())) {
                continue;
            }
            JsonObject s = new JsonObject();
            s.addProperty("name", exam.name());
            s.addProperty("subject", exam.subject());
            if (exam.level() != null) {
                s.addProperty("level", exam.level());
            } else {
                s.add("level", JsonNull.INSTANCE);
            }
            JsonArray years = new JsonArray();
            yearsByExam.get(exam.key()).forEach(years::add);
            s.add("years", years);
            subjects.add(exam.key(), s);
        }
        root.add("subjects", subjects);

        JsonObject citiesJson = new JsonObject();
        int count = 0;
        for (Cities.City city : Cities.ORDERED) {
            Map<String, SchoolSubjects> schools = cities.get(city.fullName());
            if (schools == null) {
                continue;
            }
            JsonObject schoolsJson = new JsonObject();
            for (Map.Entry<String, SchoolSubjects> e : new TreeMap<>(schools).entrySet()) {
                String[] curated = School.schoolCodes.get(e.getKey());
                SchoolType type = SchoolType.of(e.getKey());
                JsonObject school = new JsonObject();
                school.addProperty("fullName", curated != null ? curated[2] : e.getValue().csvName);
                school.addProperty("shortName", curated != null ? curated[1] : e.getValue().csvName);
                school.addProperty("isPrivate", type.isPrivate());
                school.addProperty("financing", type.apiValue());
                school.add("subjects", toJson(e.getValue()));
                schoolsJson.add(e.getKey(), school);
                count++;
            }
            JsonObject cityJson = new JsonObject();
            cityJson.addProperty("fullName", city.fullName());
            cityJson.addProperty("shortName", city.shortName());
            cityJson.add("schools", schoolsJson);
            citiesJson.add(city.hrefName(), cityJson);
        }
        root.add("cities", citiesJson);

        Path file = Path.of(OUTPUT_BASE, GRADE, "subjects.json");
        Files.writeString(file, gson.toJson(root) + "\n");
        System.out.println("Generated: " + file + " (" + count + " schools, " + subjects.size() + " exams)");
    }
}
