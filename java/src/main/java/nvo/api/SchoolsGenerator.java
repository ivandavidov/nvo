package nvo.api;

import com.google.gson.Gson;
import com.google.gson.GsonBuilder;
import com.google.gson.JsonArray;
import com.google.gson.JsonNull;
import com.google.gson.JsonObject;

import nvo.Cities;
import nvo.School;
import nvo.SchoolType;

import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;

import static nvo.api.GeneratorUtils.*;
import static nvo.api.JsonGenerator.*;

/**
 * Generates the per-school API surface, keyed by the canonical school code:
 * <ul>
 *   <li>{@code schools/{code}.json} - full cross-grade document (identity, city,
 *       per-grade score/student time series and ranks);</li>
 *   <li>{@code schools.json} - bulk identity lookup (now data-driven, with the grades a
 *       school participates in);</li>
 *   <li>{@code schools-index.json} - compact array for the client-side school search box.</li>
 * </ul>
 * The school universe is the union of codes that actually appear in the normalized data across
 * all grades (so every listed school has real data and a future {@code /school/{code}/} page).
 */
public class SchoolsGenerator {

    private static final String[] GRADE_KEYS = {"4", "7", "10", "12"};

    public void generate() throws Exception {
        Gson gson = new GsonBuilder().serializeNulls().create();
        GradeDataGenerator gradeData = new GradeDataGenerator();

        // slug -> City, for resolving a school's city name from its slug.
        Map<String, Cities.City> cityBySlug = new HashMap<>();
        for (Cities.City c : Cities.ORDERED) {
            cityBySlug.put(c.hrefName(), c);
        }

        // Parse every grade once and build the per-grade ranking universe.
        Map<String, Map<String, Map<String, SchoolData>>> citySchoolsByGrade = new LinkedHashMap<>();
        Map<String, List<RankedSchool>> allByGrade = new LinkedHashMap<>();
        Map<String, Map<String, RankedSchool>> byCodeByGrade = new LinkedHashMap<>();
        // The national ranking of every year once per grade (the per-year rank arrays need all of them).
        Map<String, List<Map<String, int[]>>> nationalByYearByGrade = new LinkedHashMap<>();

        for (String grade : GRADE_KEYS) {
            Map<String, Map<String, SchoolData>> citySchools = gradeData.parseGrade(grade);
            citySchoolsByGrade.put(grade, citySchools);
            List<RankedSchool> all = RankingsGenerator.buildAllSchools(citySchools);
            allByGrade.put(grade, all);
            Map<String, RankedSchool> byCode = new LinkedHashMap<>();
            for (RankedSchool rs : all) {
                byCode.put(rs.code(), rs);
            }
            byCodeByGrade.put(grade, byCode);
            int years = all.stream().mapToInt(rs -> rs.sd().belScore.length).max().orElse(0);
            List<Map<String, int[]>> nationalByYear = new ArrayList<>();
            for (int i = 0; i < years; i++) {
                final int yearIndex = i;
                nationalByYear.add(RankingsGenerator.nationalYearRank(
                        all.stream().filter(rs -> yearIndex < rs.sd().belScore.length).toList(), yearIndex));
            }
            nationalByYearByGrade.put(grade, nationalByYear);
        }

        // Union of every code that has data in any grade, sorted numerically for stable output.
        Set<String> codeSet = new LinkedHashSet<>();
        for (String grade : GRADE_KEYS) {
            codeSet.addAll(byCodeByGrade.get(grade).keySet());
        }
        List<String> codes = new ArrayList<>(codeSet);
        codes.sort(Comparator.comparingLong(SchoolsGenerator::codeSortKey).thenComparing(Comparator.naturalOrder()));

        Path schoolsDir = Path.of(OUTPUT_BASE, "schools");
        cleanDirectory(schoolsDir);
        DziSubjectsGenerator dziSubjects = DziSubjectsGenerator.read();

        JsonObject bulkSchools = new JsonObject();
        JsonArray indexArr = new JsonArray();

        // Официалните имена (data/school-names.json) - кодовете без запис се изброяват, за да се добавят.
        Map<String, OfficialNames.Names> officialNames = OfficialNames.load();
        Map<String, String> registerStatus = OfficialNames.loadRegisterStatus();
        List<String> withoutOfficialName = new ArrayList<>();

        for (String code : codes) {
            // Identity comes from the first grade the school appears in (same across grades).
            RankedSchool identity = null;
            for (String grade : GRADE_KEYS) {
                RankedSchool rs = byCodeByGrade.get(grade).get(code);
                if (rs != null) {
                    identity = rs;
                    break;
                }
            }
            if (identity == null) {
                continue;
            }

            String[] override = School.schoolCodes.get(code);
            String website = override != null && override.length > 3 ? override[3] : null;

            String citySlug = identity.citySlugs().isEmpty() ? null : identity.citySlugs().get(0);
            Cities.City cityObj = citySlug != null ? cityBySlug.get(citySlug) : null;

            JsonArray gradeListArr = new JsonArray();
            JsonObject gradesJson = new JsonObject();
            int maxGradeYears = 0;
            for (String grade : GRADE_KEYS) {
                RankedSchool rs = byCodeByGrade.get(grade).get(code);
                if (rs == null) {
                    continue;
                }
                gradeListArr.add(Integer.parseInt(grade));
                JsonObject gradeJson = buildGradeObject(rs, allByGrade.get(grade),
                        citySchoolsByGrade.get(grade), cityBySlug, nationalByYearByGrade.get(grade));
                if (grade.equals(DziSubjectsGenerator.GRADE) && !rs.citySlugs().isEmpty()) {
                    String city = cityBySlug.get(rs.citySlugs().get(0)).fullName();
                    gradeJson.add("subjects", dziSubjects.subjects(city, code));
                }
                gradesJson.add(grade, gradeJson);
                maxGradeYears = Math.max(maxGradeYears, rs.sd().belScore.length);
            }

            // ---- schools/{code}.json (full cross-grade document) ----
            JsonObject individual = new JsonObject();
            individual.addProperty("code", code);
            individual.addProperty("fullName", identity.fullName());
            individual.addProperty("shortName", identity.shortName());
            OfficialNames.Names names = officialNames.get(code);
            if (names == null) {
                withoutOfficialName.add(code);
            }
            addNames(individual, names);
            addStatus(individual, registerStatus.get(code));
            individual.addProperty("isPrivate", identity.isPrivate());
            individual.addProperty("financing", identity.type().apiValue());
            if (website != null) {
                individual.addProperty("website", website);
            } else {
                individual.add("website", JsonNull.INSTANCE);
            }
            individual.add("city", cityJson(cityObj));
            // Span the widest grade this school has; per-grade blocks each carry their own
            // yearsRange, so consumers align each grade to its own years.
            individual.add("yearsRange", buildYearsRange(FIRST_YEAR + maxGradeYears - 1));
            individual.add("grades", gradesJson);
            Files.writeString(schoolsDir.resolve(code + ".json"), collapseArrays(gson.toJson(individual)) + "\n");

            // ---- schools.json bulk entry (identity + grades participated + city slug) ----
            JsonObject bulk = new JsonObject();
            bulk.addProperty("shortName", identity.shortName());
            bulk.addProperty("fullName", identity.fullName());
            addNames(bulk, names);
            addStatus(bulk, registerStatus.get(code));
            if (website != null) {
                bulk.addProperty("website", website);
            } else {
                bulk.add("website", JsonNull.INSTANCE);
            }
            bulk.addProperty("isPrivate", identity.isPrivate());
            bulk.addProperty("financing", identity.type().apiValue());
            if (cityObj != null) {
                bulk.addProperty("city", cityObj.hrefName());
            } else {
                bulk.add("city", JsonNull.INSTANCE);
            }
            bulk.add("grades", gradeListArr.deepCopy());
            bulkSchools.add(code, bulk);

            // ---- schools-index.json entry (compact, for the search box) ----
            JsonObject idx = new JsonObject();
            idx.addProperty("code", code);
            idx.addProperty("shortName", identity.shortName());
            idx.addProperty("fullName", identity.fullName());
            idx.addProperty("isPrivate", identity.isPrivate());
            idx.addProperty("financing", identity.type().apiValue());
            idx.addProperty("city", cityObj != null ? cityObj.fullName() : "");
            // Position of the city in Cities.ORDERED, so the search box can sort results
            // in the same order the cities are listed across the site.
            idx.addProperty("cityOrder", cityObj != null ? cityObj.i() : Integer.MAX_VALUE);
            idx.add("grades", gradeListArr.deepCopy());
            indexArr.add(idx);
        }

        JsonObject schoolsRoot = new JsonObject();
        schoolsRoot.add("schools", bulkSchools);
        Files.writeString(Path.of(OUTPUT_BASE, "schools.json"), collapseArrays(gson.toJson(schoolsRoot)) + "\n");

        JsonObject indexRoot = new JsonObject();
        indexRoot.add("schools", indexArr);
        Files.writeString(Path.of(OUTPUT_BASE, "schools-index.json"), collapseArrays(gson.toJson(indexRoot)) + "\n");

        if (!withoutOfficialName.isEmpty()) {
            System.out.println("SchoolsGenerator: " + withoutOfficialName.size()
                    + " school(s) without an entry in data/school-names.json: " + String.join(", ", withoutOfficialName));
        }
        System.out.println("Generated: schools.json, schools-index.json, schools/{code}.json ("
                + codes.size() + " schools)");
    }

    /**
     * Builds the per-grade block: score/student time series plus latest-year national and city
     * ranks (among all schools and among the schools of the same type), and the 3-year median
     * national rank (ending at the latest year), and the national and city rank of every year
     * (the history behind the latest-year ranks, used by the school brochure PDF).
     */
    private JsonObject buildGradeObject(RankedSchool rs, List<RankedSchool> all,
                                        Map<String, Map<String, SchoolData>> citySchools,
                                        Map<String, Cities.City> cityBySlug,
                                        List<Map<String, int[]>> nationalByYear) {
        SchoolData sd = rs.sd();
        // Per-grade arrays carry only that grade's own years (DZI reaches one year further than
        // NVO), so every index below is bounded by this grade's length, never the global maximum.
        int lastIdx = sd.belScore.length - 1;
        JsonObject gj = new JsonObject();
        gj.add("belScore", toDoubleArray(sd.belScore));
        gj.add("matScore", toDoubleArray(sd.matScore));
        gj.add("belStudents", toIntArray(sd.belStudents));
        gj.add("matStudents", toIntArray(sd.matStudents));
        gj.add("yearsRange", buildYearsRange(FIRST_YEAR + lastIdx));

        int latestIdx = -1;
        for (int i = lastIdx; i >= 0; i--) {
            if (sd.belScore[i] != null && sd.matScore[i] != null) {
                latestIdx = i;
                break;
            }
        }

        if (latestIdx >= 0) {
            gj.addProperty("latestYear", FIRST_YEAR + latestIdx);
            int[] nat = nationalByYear.get(latestIdx).get(rs.code());
            if (nat != null) {
                gj.addProperty("nationalRank", nat[0]);
                gj.addProperty("nationalTotal", nat[1]);
            }
            int[] city = cityRank(rs, citySchools, cityBySlug, latestIdx, null);
            if (city != null) {
                gj.addProperty("cityRank", city[0]);
                gj.addProperty("cityTotal", city[1]);
            }
            List<RankedSchool> sameType = all.stream().filter(o -> o.type() == rs.type()).toList();
            int[] natType = RankingsGenerator.nationalYearRank(sameType, latestIdx).get(rs.code());
            if (natType != null) {
                gj.addProperty("nationalTypeRank", natType[0]);
                gj.addProperty("nationalTypeTotal", natType[1]);
            }
            int[] cityType = cityRank(rs, citySchools, cityBySlug, latestIdx, rs.type());
            if (cityType != null) {
                gj.addProperty("cityTypeRank", cityType[0]);
                gj.addProperty("cityTypeTotal", cityType[1]);
            }
        } else {
            gj.add("latestYear", JsonNull.INSTANCE);
        }

        // Per-year ranks aligned with yearsRange (null = no rank that year: a subject is missing).
        JsonArray natRanks = new JsonArray();
        JsonArray natTotals = new JsonArray();
        JsonArray cityRanks = new JsonArray();
        JsonArray cityTotals = new JsonArray();
        for (int i = 0; i <= lastIdx; i++) {
            int[] n = i < nationalByYear.size() ? nationalByYear.get(i).get(rs.code()) : null;
            int[] c = n != null ? cityRank(rs, citySchools, cityBySlug, i, null) : null;
            addRank(natRanks, natTotals, n);
            addRank(cityRanks, cityTotals, c);
        }
        gj.add("nationalRanks", natRanks);
        gj.add("nationalTotals", natTotals);
        gj.add("cityRanks", cityRanks);
        gj.add("cityTotals", cityTotals);

        int[] median = RankingsGenerator.nationalMedianRank(all, lastIdx).get(rs.code());
        if (median != null) {
            gj.addProperty("medianRank", median[0]);
            if (median[1] >= 0) {
                gj.addProperty("medianAdjustedRank", median[1]);
            } else {
                gj.add("medianAdjustedRank", JsonNull.INSTANCE);
            }
            gj.addProperty("medianTotal", median[2]);
            gj.addProperty("medianEndYear", FIRST_YEAR + lastIdx);
        }
        return gj;
    }

    private static void addRank(JsonArray ranks, JsonArray totals, int[] rank) {
        if (rank == null) {
            ranks.add(JsonNull.INSTANCE);
            totals.add(JsonNull.INSTANCE);
        } else {
            ranks.add(rank[0]);
            totals.add(rank[1]);
        }
    }

    /**
     * Rank of the school within its primary city for the given year, by (BEL+MAT)/2 descending.
     * Matches the ordering used by the per-city landing pages. With a type, only the schools of
     * that type in the city are ranked.
     *
     * @return [rank (1-based), total ranked schools in the city] or {@code null}
     */
    private int[] cityRank(RankedSchool rs, Map<String, Map<String, SchoolData>> citySchools,
                           Map<String, Cities.City> cityBySlug, int yearIndex, SchoolType type) {
        if (rs.citySlugs().isEmpty()) {
            return null;
        }
        Cities.City city = cityBySlug.get(rs.citySlugs().get(0));
        if (city == null) {
            return null;
        }
        Map<String, SchoolData> schools = citySchools.get(city.fullName());
        if (schools == null) {
            return null;
        }
        List<Map.Entry<String, SchoolData>> ranked = new ArrayList<>();
        for (Map.Entry<String, SchoolData> e : schools.entrySet()) {
            SchoolData d = e.getValue();
            if (d.belScore[yearIndex] != null && d.matScore[yearIndex] != null
                    && (type == null || SchoolType.of(e.getKey()) == type)) {
                ranked.add(e);
            }
        }
        ranked.sort(Comparator.comparingDouble((Map.Entry<String, SchoolData> e) ->
                (e.getValue().belScore[yearIndex] + e.getValue().matScore[yearIndex]) / 2.0).reversed());
        for (int i = 0; i < ranked.size(); i++) {
            if (ranked.get(i).getKey().equals(rs.code())) {
                return new int[]{i + 1, ranked.size()};
            }
        }
        return null;
    }

    private static com.google.gson.JsonElement cityJson(Cities.City cityObj) {
        if (cityObj == null) {
            return JsonNull.INSTANCE;
        }
        JsonObject cityJ = new JsonObject();
        cityJ.addProperty("slug", cityObj.hrefName());
        cityJ.addProperty("name", cityObj.fullName());
        return cityJ;
    }

    private static long codeSortKey(String code) {
        try {
            return Long.parseLong(code);
        } catch (NumberFormatException e) {
            return Long.MAX_VALUE;
        }
    }

    /** Статусът в регистъра на МОН ("действаща", "закрита", "преобразувана (закрита)", "отписана", "заличена") или null. */
    private static void addStatus(JsonObject target, String status) {
        if (status != null) {
            target.addProperty("registerStatus", status);
        } else {
            target.add("registerStatus", JsonNull.INSTANCE);
        }
    }

    /** monName / officialName от data/school-names.json (null, ако училището няма запис). */
    private static void addNames(JsonObject target, OfficialNames.Names names) {
        if (names != null && names.monName() != null) {
            target.addProperty("monName", names.monName());
        } else {
            target.add("monName", JsonNull.INSTANCE);
        }
        if (names != null && names.officialName() != null) {
            target.addProperty("officialName", names.officialName());
        } else {
            target.add("officialName", JsonNull.INSTANCE);
        }
    }
}
