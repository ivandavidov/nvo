#!/bin/zsh

set -ex

cd java
./mvnw clean package
cd target
java -jar nvo-v2.jar normalize
# Кодовете на училищата: грешка при код, който не е 6–7 цифри (напр. изгубени нули); информация за смени на код от МОН.
java -cp nvo-v2.jar nvo.CodeCheck
# Баловете за София (XLSX → normalized CSV) - преди проверката, за да минат и те през нея.
java -cp nvo-v2.jar nvo.RuoNormalizer all
# Стойностите: грешка при невъзможен резултат, бал или брой ученици, преди нещо да е записано в docs/;
# съмнителните само се изброяват (вж. ValueCheck).
java -cp nvo-v2.jar nvo.ValueCheck
# The per-school API documents (from the normalized data only) before the balove data, which marks
# the schools with a profile page (ruo-{city}.js "s").
java -cp nvo-v2.jar nvo.api.JsonGenerator schools
# Generate balove pages first so data/grade-{grade}.json can expose city RUO availability via si[*].r.
java -cp nvo-v2.jar nvo.RuoDecomplexor sofia
java -cp nvo-v2.jar nvo.RuoPage sofia
for ruo_city in plovdiv asenovgrad karlovo sopot purvomai rakovski hisaria stanbiliiski kuklen suedinenie perushtitsa krichim varna aksakovo beloslav dulgopol provadia suvorovo burgas aitos karnobat nesebar pomorie sozopol sredets tsarevo ruse biala-ruse stara-zagora kazanluk radnevo chirpan pleven belene knezha levski sliven kotel dobrich balchik kavarna tervel shumen veliki-preslav pernik radomir haskovo dimitrovgrad liubimets svilengrad simeonovgrad topolovgrad harmanli blagoevgrad bansko petrich razlog sandanski simitli iakoruda iambol elhovo straldzha veliko-turnovo gorna-oryahovitsa elena liaskovets pavlikeni svishtov strazhitsa pazardzhik velingrad peshtera rakitovo septemvri strelcha panagiurishte vratsa biala-slatina kozlodui mezdra oriahovo gabrovo drianovo sevlievo triavna kurdzhali krumovgrad momchilgrad montana berkovitsa vurshets lom kiustendil dupnitsa bobov-dol vidin belogradchik turgovishte omurtag popovo lovech lukovit teteven troyan razgrad isperih kubrat silistra dulovo tutrakan smolian devin zlatograd madan chepelare bozhurishte botevgrad godech dolna-bania elin-pelin etropole zlatitsa ihtiman kostenets kostinbrod pirdop pravets samokov svoge slivnitsa; do
  java -cp nvo-v2.jar nvo.RuoDecomplexor "$ruo_city"
  java -cp nvo-v2.jar nvo.RuoPage "$ruo_city"
done
java -cp nvo-v2.jar nvo.RuoIndexPage
java -jar nvo-v2.jar 4
java -jar nvo-v2.jar 7
java -jar nvo-v2.jar 10
java -jar nvo-v2.jar 12
java -cp nvo-v2.jar nvo.api.JsonGenerator index
java -cp nvo-v2.jar nvo.api.JsonGenerator cities
java -cp nvo-v2.jar nvo.api.JsonGenerator 4
java -cp nvo-v2.jar nvo.api.JsonGenerator 7
java -cp nvo-v2.jar nvo.api.JsonGenerator 10
java -cp nvo-v2.jar nvo.api.JsonGenerator 12
# Per-school pages read the schools/{code}.json produced by the 'schools' step above.
java -cp nvo-v2.jar nvo.api.JsonGenerator school-pages
# Grade pages (/4/, /7/, /10/, /12/ + embed.html) from data/grade-*.json and the city/year pages above.
java -cp nvo-v2.jar nvo.site.GradePageGenerator
# The exam tests catalogue (/testove/) from data/mon/exam-tests.csv (links to the files on mon.bg).
java -cp nvo-v2.jar nvo.site.TestsPageGenerator
# Blog home from docs/blog/posts.json, then the site home (needs the posts manifest + data/grade-*.json).
java -cp nvo-v2.jar nvo.site.BlogIndexGenerator
java -cp nvo-v2.jar nvo.site.HomePageGenerator
# Site-internal search index (reads api/v1/schools-index.json + cities.json) and the shared
# header/footer/head blocks in hand-written pages (between <!-- nv:* --> markers).
java -cp nvo-v2.jar nvo.site.SearchIndexGenerator
java -cp nvo-v2.jar nvo.site.LayoutSync
java -cp nvo-v2.jar nvo.SitemapGenerator
