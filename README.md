# Päevik

Päevik on isiklik veebirakendus (PWA) iPhone'ile. See töötab ka ilma võrguta ja kontot pole vaja.

Aadress: https://nfinity2.github.io/personal-pwa/

## Miks see on olemas

Koolipäev, trenn, odavad õhtusöögid ja poeskäik on ühes rakenduses. Andmed on ainult sinu telefonis. Serverit ega analüütikat pole.

## Mida see teeb

All on neli vahekaarti: Täna, Trenn, Toit ja Pood. Seaded avanevad Täna-vaate paremast ülanurgast.

### Täna

- Õhtusöök: tänane roog menüüst. „Märgi tehtuks“ võtab ained kapist, „Võta tagasi“ paneb need tagasi.
- Trenn: viimase trenni harjutused ja järgmine sinu enda trenn, mis on kõige kauem tegemata. „Alusta“ avab selle kohe.
- Kaal: „Kaal täna“ ja seitsme päeva keskmine.
- „Ava tunniplaan“. Kui linki pole, näed „Lisa tunniplaani link“.
- Kui viimane varukoopia on üle kahe nädala vana, näed meeldetuletust ja nuppu „Tee varukoopia“.

### Trenn

Valmis kavasid pole. Harjutused kirjutad ise.

- Uus harjutus: „Mis harjutus“, „Seeriaid“, „Kordusi“ ja „Kaal (kg)“. Kordused ja kaalu võib alguses tühjaks jätta.
- „Alusta“ laseb seeriad ükshaaval salvestada ja käivitab puhkuse taimeri.
- „Juba tehtud“ salvestab kõik seeriad korraga. Siis on korduste arv vajalik.
- Varem tehtud harjutused on nuppudena ees. Puuduta ja viimased numbrid tulevad väljadele.
- Seeriat saab muuta („Muuda“) ja tühistada („Tühista“). „Lisa seeria“ lisab veel ühe.
- Puhkuse taimeril on „+30 s“ ja „Lõpeta“.
- Kui eelmine kord tulid kõik seeriad täis, pakub rakendus suuremat kaalu („Proovi … kg“).
- „Jäta tänased harjutused trennina meelde“: anna nimi ja vajuta „Jäta meelde“. Salvestatud trenn ilmub jaotisse „Minu trennid“ ja avaneb ühe puudutusega.
- „Rekord“ ilmub seeria juurde, kui tõstsid rohkem kui kunagi varem või tegid sama raskusega rohkem kordusi.
- „Vaata arengut“: sinu parim tulemus, kehakaal ja iga harjutuse graafik. „Jõud“ on hinnang, kui palju tõstaksid ühe korra (arvutatud raskusest ja kuni 12 kordusest), „Kilod“ on trenni raskeim seeria.
- „Ajalugu“: kõik trennipäevad. Vanu seeriaid saab muuta ja tühistada ning ununenud trenni tagantjärele lisada.
- Kui parim tulemus on kuu aega paigal seisnud, on see „Vaata arengut“ lehel kirjas.
- Trenni jagamine: „Muuda harjutusi“, „Saada“. Sõber kleebib sõnumi kohta „Lisa sõbra trenn“. Sinu raskusi ega tulemusi sõnumis pole.
- „Muuda harjutusi“: nimi, seeriad, korduste vahemik, puhkus ja kaalu samm. Seal saab harjutuse peita või taastada ja salvestatud trenni kustutada.
- Sulgpall: kuupäev ja kestus (60, 90, 120 min või „Oma aeg“), siis „Lisa sulgpall“.

### Toit

**Menüü**

- „Koosta menüü“ teeb õhtusöökide plaani esmaspäevast neljapäevani. Alates reedest planeeritakse järgmine nädal.
- Rakendus valib sisestatud hindade järgi odavaima sobiva menüü. See arvestab, mis sul kapis on ja kui palju kaloreid õhtusöögis vähemalt olema peab.
- Menüü juures on ostude summa, pood ja eelarve. Kui eelarvest jääb puudu, on see kirjas.
- „Vaheta õhtusöök“ asendab ühe õhtu roa, näitab hinnavahet ja uuendab ostunimekirja.
- Profiilis „Menüüst välja“ märgitud ainetega retsepte menüüsse ei panda.
- Puuduva hinnaga retseptid jäävad välja. Rakendus näitab, mis hinnad puudu on.
- „Märgi tehtuks“ võtab ained kapist maha. „Võta tagasi“ paneb need tagasi.
- Lehe lõpus on „Nädala nõuandja“.

**Retseptid**

- Jaotus toidukorra järgi (Hommik, Õhtu, Vahepala) ja kalorite järgi: alla 500, 500–899 ja vähemalt 900 kcal.
- Otsing leiab retsepti nime või koostisainete järgi, näiteks `muna juust`.
- „Sõin selle“ võtab ained kapist. „Võta tagasi“ paneb need tagasi.
- „Lisa ained ostunimekirja“ lisab retsepti puuduvad ained. Menüü õhtusöökideks mõeldud ained jäävad arvestusest välja.
- Menüüsse lähevad ainult õhtusöögid, mis ületavad Seadetes määratud kalorite piiri.
- Kaasas on 91 retsepti, mis valmivad pliidil, mikrolaineahjus või ilma kuumutamata. Kalorid ja valk on hinnangulised (≈).
- Taldriku pilt joonistatakse retsepti koostisainetest.
- „Lisa oma retsept“, „Muuda“ ja „Eemalda retsept“. Eemaldatud retsepti saab taastada.

**Retsept lingilt või pildilt**

Nii saad tuua retsepti näiteks Nami-Namist või TikTokist. Rakendus ise linke ei ava, retsepti loeb sinu AI-rakendus.

1. Ava „Retseptid“ ja vajuta lehe lõpus „Too retsept lingilt või pildilt“.
2. Kleebi link või retsepti tekst või vali ekraanipilt. TikToki videot AI alati avada ei saa. Siis kasuta ekraanipilti või video kirjelduse teksti.
3. „Saada AI-le“ jagab selle koos valmis juhisega, näiteks Claude'i rakendusse. „Kopeeri ainult juhis“ sobib siis, kui lisad pildi AI-rakenduses ise.
4. Kopeeri vastus, tule tagasi ja vajuta „Kleebi vastus“.
5. Kontrolli nime, kaloreid, koguseid ja samme. Iga aine juures on kirjas, kas see on rakenduses olemas või „Uus aine“. Valikut saab muuta.
6. „Salvesta retsept“ lisab retsepti ja uued ained. Kalorid ja valk on hinnangulised (≈).

Uutel ainetel hinda pole ja pakendi suurus on hinnanguline. Õhtusöök pääseb menüüsse siis, kui kõigi ainete hinnad on Hinnad lehel olemas.

**Kapp**

- „Lisa kappi“: kirjuta iga asi eraldi reale, näiteks `Riis 500 g` või `Leib`.
- Kogust saab muuta ja rea eemaldada.
- Vanema värske toidu juures on „kontrolli värskust“.

**Hinnad**

- Kaks poodi: Rimi ja Coop.
- Alguses kasutab rakendus ligikaudseid hindu (märk ≈), mis pärinevad Eesti poodide avalikest hindadest detsembris 2026. Need ei uuene ise. Sinu sisestatud või tšekilt loetud hind asendab ligikaudse kohe.
- Seafileel ja räimefileel ligikaudset hinda pole.
- Pakendite suurused on alguses hinnangulised. Suuruse muutmiseks puuduta seda.

### Pood

- Ostunimekiri menüü põhjal: „Osta“ ja „Korvis“, kogusumma ja korvi summa.
- Hinnata kaup on märgitud („hinnata“). Siis pole summa täielik.
- „Lisa ise“: oma kaup ja soovi korral hind, näiteks `Riis 500 g`. Linnuke „Toit: pane pärast ostu kappi“ viib selle pärast ostu kappi.
- „Ostud tehtud“ viib linnukesega toidud kappi, kirjutab summa kulutustesse ja eemaldab read nimekirjast.
- „Vaata kulutusi“: see nädal, see kuu ja eelmine kuu. Ostu saab lisada ka käsitsi.

### Seaded

- Profiil: „Nimi“, „Sünniaasta“, „Pikkus“, „Kaal täna“, „Kaalu eesmärk“, „Allergiad ja mida ma ei söö“, „Menüüst välja“.
- Välimus: „Põhivärv“, „Tausta värv“, taustapilt ja „Pildi tumedus“. „Taasta algne välimus“ võtab muudatused tagasi.
- Toit: „Õhtusöök vähemalt“, „Nädala eelarve“, „Pood“, „Õhtusööke nädalas“, „Kohvipiim nimekirja“ ja „Kohvipiima nädalas“.
- Kool: „Tunniplaani link“ (peab algama `https://`).
- Andmed: „Tee varukoopia“ ja „Taasta varukoopiast“.

## Paigaldamine iPhone'i

1. Ava https://nfinity2.github.io/personal-pwa/ Safaris.
2. Vajuta jagamise nuppu (Jaga).
3. Vali „Lisa avakuvale“.
4. Ava rakendus avakuvalt.

Paigalda enne andmete sisestamist. iOS hoiab Safari ja avakuva rakenduse andmeid eraldi.

Rakendust võib kasutada igaüks. Igaühe andmed jäävad tema enda telefoni.

Esimene avamine vajab võrku. Pärast seda töötab rakendus ka ilma. Kui on uus versioon, näed teadet „Uus versioon on valmis.“ ja nuppu „Uuenda“.

## Esimesed sammud

1. Ava Seaded. Täida profiil ja toidu seaded. Soovi korral lisa tunniplaani link.
2. Toit, Kapp: kirjuta, mis sul kodus on.
3. Toit, Hinnad: vali pood. Võid alustada ligikaudsete hindadega ja parandada neid tšekkidega.
4. Toit, Menüü: „Koosta menüü“.
5. Pood: märgi ostes kaubad ära ja vajuta „Ostud tehtud“ või loe hoopis tšekk sisse.
6. Trenn: kirjuta esimene harjutus.
7. Seaded, Andmed: „Tee varukoopia“.

## Tšekk

Rakenduses endas tehisaru pole ja pilte see ei loe. See koostab juhise, mille saadad koos pildiga oma AI-rakendusse.

1. Ava Pood (või Toit, Hinnad) ja vajuta „Loe tšekk sisse“.
2. Vajuta „Vali tšeki pilt“, seejärel „Saada AI-le“.
3. Kui pilti ei saa jagada, vajuta „Kopeeri ainult juhis“ ja lisa pilt AI-rakenduses ise.
4. Kopeeri AI vastus, tule tagasi ja vajuta „Kleebi vastus“. Teksti saab kleepida ka käsitsi: „Kleebi tekst ise“, siis „Loe tekst“.
5. Kontrolli iga rida: aine, pakendi suurus, ühe pakendi hind ja kui palju läheb kappi.
6. Vajuta „Salvesta“. Salvestatakse ainult linnukesega read.

Linnuke „Pane ostud kappi“ lisab kaubad kappi, võtab need ostunimekirjast maha ja kirjutab summa kulutustesse. Siis pole vaja „Ostud tehtud“ vajutada ega summat käsitsi lisada. Võta linnuke ära, kui tahad vana tšekiga ainult hindu uuendada. Kaup, mida Päevik ei tunne, läheb kappi oma nimega. Kui sama asja on täna või eile juba kappi lisatud, jääb kogus tühjaks, et see topelt ei läheks. Kaalu järgi ostetud asjadel, mida kapp loeb tükkides (näiteks banaan), kirjuta ise, mitu tükki ostsid.

## Nädala nõuandja

1. Ava Toit, Menüü ja keri lõppu.
2. Soovi korral vaata teksti: „Vaata, mida saadetakse“.
3. Vajuta „Küsi AI-lt“ või „Kopeeri küsimus“.
4. Saada või kleebi küsimus oma AI-rakendusse. Vastust loed seal.

## Andmed, varukoopiad ja privaatsus

- Andmed on telefoni brauseri andmebaasis (IndexedDB). Serverit, kontot ega analüütikat pole.
- iOS võib veebirakenduse andmed kustutada. Rakendus küsib püsivat salvestust, aga tee siiski varukoopiaid.
- „Tee varukoopia“ teeb JSON-faili (`paevik-AAAA-KK-PP.json`). Salvesta see näiteks Files-rakendusse.
- „Taasta varukoopiast“ asendab praegused andmed. Enne küsitakse kinnitust.
- Varukoopias on sinu isiklikud andmed. Ära jaga seda.

Telefonist läheb välja ainult see, mida ise jagad või avad:

- Nädala nõuandja küsimus. Selles on profiil ilma nimeta, toidu seaded, menüü, kapp, ostunimekiri ja hinnad.
- Tšeki pilt koos juhisega. Juhises on koostisainete nimed.
- Sõbrale saadetud trenn: trenni nimi, harjutused ja seeriad.
- Varukoopia fail.
- Tunniplaani link, mis avaneb brauseris.

Rakenduse enda failid ja uuendused tulevad GitHub Pagesist.

## Piirangud

- Ainult tume kujundus.
- Menüü vaatab ainult retsepti koostisaineid. Jälgi ja maitseaineid see ei kontrolli: allergia korral loe pakendit.
- Apple Healthiga ühendust pole.
- Tunniplaan on ainult link. Rakendus tunde ei loe.
- Päevas söödud kaloreid rakendus ei loe.
- Tšekilt lugemist pole veel päris tšekiga proovitud.

## Arendajale

### Vajalik

- Node.js 22.12 või uuem 22 (GitHubis kasutatakse versiooni 22).
- npm.

Kasutusel on Vite, Svelte 5, TypeScript, Dexie, vite-plugin-pwa ja Vitest.

### Käsud

```bash
npm ci            # sõltuvused
npm run dev       # arendusserver
npm run check     # tüübikontroll
npm run test      # testid
npm run build     # tootmisversioon kausta dist/
npm run preview   # tehtud versiooni eelvaade
npm run verify    # check, test ja build järjest
npm run icons     # PNG-ikoonid failist scripts/icon.svg
```

`npm run icons` vajab Playwrighti, mida projekti sõltuvustes pole.

### Kaustad

```
src/screens/      üks fail iga vaate kohta
src/components/   jagatud komponendid (food, settings, training)
src/lib/          loogika ilma kasutajaliideseta
src/lib/db/       andmebaasi skeem, algandmed, varukoopia
src/lib/planner/  menüü planeerija
tests/            Vitesti testid
scripts/          ikoonide tegemine
public/           ikoonid
docs/PLAN.md      plaan
```

Kasutajaliides on eesti keeles. Kood, kommentaarid ja `docs/` on inglise keeles.

### Avaldamine

Iga push harusse `main` käivitab `.github/workflows/deploy.yml`. See paigaldab sõltuvused, käivitab `npm run verify` ja avaldab kausta `dist` GitHub Pagesi. Töövoo saab käivitada ka käsitsi.

### Oma koopia

1. Tee repost fork.
2. Ava oma forgi Settings, Pages ja vali Source: GitHub Actions.
3. Kui repo nimi on muu kui `personal-pwa`, muuda failis `vite.config.ts` rida `const base = '/personal-pwa/'`.
4. Luba forgi vahekaardil Actions töövood ja tee push harusse `main`.

Aadress on siis `https://<kasutaja>.github.io/<repo>/`.

## Litsents

Repos pole LICENSE-faili. Litsentsi pole määratud. Kaasas olev font Barlow Condensed on SIL Open Font License 1.1 all (`src/assets/fonts/OFL.txt`).
