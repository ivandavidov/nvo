package nvo.site;

import java.util.LinkedHashMap;
import java.util.Map;

/**
 * Единственият източник на иконите на сайта (24×24, контур 2px).
 * Шаблоните ги рисуват през ламбдата {{#icon}}име{{/icon}}, а LayoutSync
 * генерира от същите данни docs/js/ui/icons.js за JS компонентите.
 */
public final class Icons {

    private static final Map<String, String> PATHS = new LinkedHashMap<>();

    static {
        // Знакът: четирите изпита (4, 7, 10, 12) в квадратчета от тетрадка по математика.
        PATHS.put("logo", "<rect width=\"24\" height=\"24\" rx=\"1.5\" fill=\"currentColor\" stroke=\"none\"/>"
                + "<path d=\"M12 0v24M0 12h24\" style=\"stroke:var(--bg)\" stroke-width=\"1\" stroke-linecap=\"butt\"/>"
                + "<g style=\"fill:var(--bg)\" stroke=\"none\" font-size=\"9.2\" font-weight=\"800\" text-anchor=\"middle\" letter-spacing=\"-0.3\"><text x=\"5.9\" y=\"9.3\">4</text><text x=\"18\" y=\"9.3\">7</text><text x=\"5.8\" y=\"21.2\">10</text><text x=\"17.8\" y=\"21.2\">12</text></g>");
        PATHS.put("search", "<circle cx=\"11\" cy=\"11\" r=\"7\"/><path d=\"m20 20-3.5-3.5\"/>");
        PATHS.put("sun", "<circle cx=\"12\" cy=\"12\" r=\"4\"/><path d=\"M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41\"/>");
        PATHS.put("moon", "<path d=\"M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z\"/>");
        PATHS.put("menu", "<path d=\"M4 7h16M4 12h16M4 17h16\"/>");
        PATHS.put("x", "<path d=\"M18 6 6 18M6 6l12 12\"/>");
        PATHS.put("plus", "<path d=\"M12 5v14M5 12h14\"/>");
        PATHS.put("minus", "<path d=\"M5 12h14\"/>");
        PATHS.put("check", "<path d=\"M20 6 9 17l-5-5\"/>");
        PATHS.put("chevron-down", "<path d=\"m6 9 6 6 6-6\"/>");
        PATHS.put("chevron-up", "<path d=\"m18 15-6-6-6 6\"/>");
        PATHS.put("chevron-right", "<path d=\"m9 18 6-6-6-6\"/>");
        PATHS.put("chevron-left", "<path d=\"m15 18-6-6 6-6\"/>");
        PATHS.put("arrow-right", "<path d=\"M5 12h14M13 5l7 7-7 7\"/>");
        PATHS.put("arrow-left", "<path d=\"M19 12H5M11 19l-7-7 7-7\"/>");
        PATHS.put("arrow-down", "<path d=\"M12 5v14M19 12l-7 7-7-7\"/>");
        PATHS.put("external", "<path d=\"M7 17 17 7M8 7h9v9\"/>");
        PATHS.put("download", "<path d=\"M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M7 10l5 5 5-5M12 15V3\"/>");
        PATHS.put("file", "<path d=\"M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z\"/><path d=\"M14 2v6h6M8 13h8M8 17h5\"/>");
        PATHS.put("link", "<path d=\"M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71\"/><path d=\"M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71\"/>");
        PATHS.put("code", "<path d=\"m16 18 6-6-6-6M8 6l-6 6 6 6\"/>");
        PATHS.put("chart", "<path d=\"M3 3v18h18\"/><path d=\"m7 15 4-4 3 3 5-6\"/>");
        PATHS.put("pie", "<path d=\"M21.21 15.89A10 10 0 1 1 8 2.83\"/><path d=\"M22 12A10 10 0 0 0 12 2v10z\"/>");
        PATHS.put("table", "<rect x=\"3\" y=\"3\" width=\"18\" height=\"18\" rx=\"2\"/><path d=\"M3 9h18M3 15h18M9 3v18\"/>");
        PATHS.put("pin", "<path d=\"M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0z\"/><circle cx=\"12\" cy=\"10\" r=\"3\"/>");
        PATHS.put("school", "<path d=\"M2 10 12 4l10 6\"/><path d=\"M5 10v10M19 10v10M3 20h18M10 20v-5h4v5\"/>");
        PATHS.put("info", "<circle cx=\"12\" cy=\"12\" r=\"10\"/><path d=\"M12 16v-4M12 8h.01\"/>");
        PATHS.put("history", "<path d=\"M3 12a9 9 0 1 0 3-6.7L3 8\"/><path d=\"M3 3v5h5M12 7v5l3 2\"/>");
        PATHS.put("users", "<path d=\"M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2\"/><circle cx=\"9\" cy=\"7\" r=\"4\"/><path d=\"M22 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75\"/>");
        PATHS.put("copy", "<rect x=\"9\" y=\"9\" width=\"13\" height=\"13\" rx=\"2\"/><path d=\"M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1\"/>");
        PATHS.put("heart", "<path d=\"M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7Z\"/>");
        PATHS.put("trophy", "<path d=\"M8 21h8M12 17v4M7 4h10v5a5 5 0 0 1-10 0V4z\"/><path d=\"M17 5h3v2a3 3 0 0 1-3 3M7 5H4v2a3 3 0 0 0 3 3\"/>");
        PATHS.put("calendar", "<rect x=\"3\" y=\"4\" width=\"18\" height=\"18\" rx=\"2\"/><path d=\"M16 2v4M8 2v4M3 10h18\"/>");
        PATHS.put("globe", "<circle cx=\"12\" cy=\"12\" r=\"10\"/><path d=\"M2 12h20M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z\"/>");
        PATHS.put("news", "<path d=\"M4 22h16a2 2 0 0 0 2-2V4a2 2 0 0 0-2-2H8a2 2 0 0 0-2 2v16a2 2 0 0 1-2 2Zm0 0a2 2 0 0 1-2-2v-9c0-1.1.9-2 2-2h2\"/><path d=\"M18 14h-8M15 18h-5M10 6h8v4h-8V6Z\"/>");
        PATHS.put("target", "<circle cx=\"12\" cy=\"12\" r=\"10\"/><circle cx=\"12\" cy=\"12\" r=\"6\"/><circle cx=\"12\" cy=\"12\" r=\"2\"/>");
        PATHS.put("trash", "<path d=\"M3 6h18M8 6V4h8v2M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6\"/>");
        PATHS.put("database", "<ellipse cx=\"12\" cy=\"5\" rx=\"9\" ry=\"3\"/><path d=\"M3 5v14c0 1.66 4 3 9 3s9-1.34 9-3V5\"/><path d=\"M3 12c0 1.66 4 3 9 3s9-1.34 9-3\"/>");
        PATHS.put("sort", "<path d=\"M12 5v14M19 12l-7 7-7-7\"/>");
        PATHS.put("eye", "<path d=\"M2 12s3-7 10-7 10 7 10 7-3 7-10 7-10-7-10-7Z\"/><circle cx=\"12\" cy=\"12\" r=\"3\"/>");
        PATHS.put("eye-off", "<path d=\"M9.88 9.88a3 3 0 1 0 4.24 4.24M10.73 5.08A10.43 10.43 0 0 1 12 5c7 0 10 7 10 7a13.16 13.16 0 0 1-1.67 2.68M6.61 6.61A13.53 13.53 0 0 0 2 12s3 7 10 7a9.74 9.74 0 0 0 5.39-1.61M2 2l20 20\"/>");
        PATHS.put("layers", "<path d=\"m12 2 10 5-10 5L2 7l10-5z\"/><path d=\"m2 17 10 5 10-5M2 12l10 5 10-5\"/>");
        PATHS.put("sparkles", "<path d=\"M12 3 13.9 8.1 19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9L12 3z\"/><path d=\"M19 15v4M17 17h4M5 3v3M3.5 4.5h3\"/>");
        PATHS.put("share", "<circle cx=\"18\" cy=\"5\" r=\"3\"/><circle cx=\"6\" cy=\"12\" r=\"3\"/><circle cx=\"18\" cy=\"19\" r=\"3\"/><path d=\"m8.59 13.51 6.83 3.98M15.41 6.51l-6.82 3.98\"/>");
        PATHS.put("filter", "<path d=\"M22 3H2l8 9.46V19l4 2v-8.54L22 3z\"/>");
        PATHS.put("grad", "<path d=\"M22 10 12 5 2 10l10 5 10-5z\"/><path d=\"M6 12v5c3 3 9 3 12 0v-5\"/>");
    }

    private Icons() {
    }

    public static Map<String, String> all() {
        return PATHS;
    }

    /** Цял SVG елемент; непознато име хвърля грешка, за да не остане празно място. */
    public static String svg(String name) {
        String paths = PATHS.get(name);
        if (paths == null) {
            throw new IllegalArgumentException("Unknown icon: " + name);
        }
        return "<svg class=\"icon\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2\""
                + " stroke-linecap=\"round\" stroke-linejoin=\"round\" aria-hidden=\"true\" focusable=\"false\">"
                + paths + "</svg>";
    }
}
