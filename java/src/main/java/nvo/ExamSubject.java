package nvo;

import java.util.List;

/**
 * Предмет от НВО или ДЗИ: ключът (в API-то и в адреса на страницата с тестовете му, docs/testove/12/{key}/),
 * пълното име (както в data/mon/exam-tests.csv) и краткият надпис. Един и същ ключ свързва
 * резултатите по предмети (api/v1/12/subjects.json) с тестовете (api/v1/tests.json).
 */
public record ExamSubject(String key, String name, String shortName) {

    public static final List<ExamSubject> ALL = List.of(
            new ExamSubject("bel", "Български език и литература", "БЕЛ"),
            new ExamSubject("matematika", "Математика", "Математика"),
            new ExamSubject("angliyski", "Английски език", "Английски"),
            new ExamSubject("nemski", "Немски език", "Немски"),
            new ExamSubject("frenski", "Френски език", "Френски"),
            new ExamSubject("ispanski", "Испански език", "Испански"),
            new ExamSubject("italianski", "Италиански език", "Италиански"),
            new ExamSubject("ruski", "Руски език", "Руски"),
            new ExamSubject("chuzhd-ezik", "Чужд език", "Чужд език"),
            new ExamSubject("biologiya", "Биология и здравно образование", "Биология"),
            new ExamSubject("himiya", "Химия и опазване на околната среда", "Химия"),
            new ExamSubject("fizika", "Физика и астрономия", "Физика"),
            new ExamSubject("istoriya", "История и цивилизации", "История"),
            new ExamSubject("geografiya", "География и икономика", "География"),
            new ExamSubject("filosofiya", "Философия", "Философия"),
            new ExamSubject("predpriemachestvo", "Предприемачество", "Предприемачество"),
            new ExamSubject("informatika", "Информатика", "Информатика"),
            new ExamSubject("it", "Информационни технологии", "ИТ"),
            new ExamSubject("muzika", "Музика", "Музика"),
            new ExamSubject("izobrazitelno-izkustvo", "Изобразително изкуство", "Изобразително изкуство"),
            new ExamSubject("chovekat-i-prirodata", "Човекът и природата", "Човекът и природата"),
            new ExamSubject("chovekat-i-obshtestvoto", "Човекът и обществото", "Човекът и обществото"),
            new ExamSubject("prirodni-nauki", "Природни науки и екология", "Природни науки"),
            new ExamSubject("obshtestveni-nauki", "Обществени науки и гражданско образование", "Обществени науки"),
            new ExamSubject("digitalni-kompetentnosti", "Дигитални компетентности", "Дигитални компетентности"));

    public static ExamSubject byKey(String key) {
        return ALL.stream().filter(s -> s.key().equals(key)).findFirst().orElseThrow();
    }
}
