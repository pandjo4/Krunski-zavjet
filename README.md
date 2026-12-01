# Crowns of the Realm

Online srednjovjekovna strateška kartaška igra za 2–4 igrača (Node.js + Express + Socket.IO), spremna za GitHub i Render.

## Pokretanje lokalno
1. `npm install`
2. `npm start`
3. Otvori `http://localhost:3000` (drugi igrač: drugi preglednik / anonimni prozor).

`npm test` pokreće testove logike igre (400 nasumičnih partija + provjere pojedinih karata).

## Deploy (GitHub + Render)
Isto kao prije: Build `npm install`, Start `npm start`. `/health` vraća JSON status.

## Struktura
- `server.js` – Express + Socket.IO ulaz
- `lib/game.js` – čista logika igre (testabilna)
- `lib/net.js` – socket događaji, reconnect, automatska igra za odspojene igrače
- `public/` – `index.html`, `style.css`, `game.js` (klijent)

## Šta je novo u 2.0
**Izgled i animacije:** novi vizuelni identitet, ukrašene karte (ikone, tierovi, folija na Kralju), 3D nagib karata pod mišem, dijeljenje karata, let karte u lokaciju s okretanjem i udarnim valom, uživo prikaz mjesta/nagrada na svakoj lokaciji, animirani obračun runde korak po korak (sjaj karata, plutajući +/- novčići, odlazak nagrađenih karata), animacija Dželata s tresom ekrana, banneri rundi, konfeti i pobjednički ekran, lebdeće čestice u pozadini, zvučni efekti (WebAudio, bez fajlova; dugme 🔊 za mute), emotikoni (💬), tooltip za svaku kartu, pravila + pregled svih karata (📜).

**Funkcionalnost:** reconnect (osvježavanje stranice te povratak u igru s istom rukom), link za pozivanje `?room=KOD`, automatska igra za odspojene igrače nakon 7 s, runda se nastavlja kad su svi spremni (ili nakon 60 s), "Nova partija" nakon kraja, kraći kod sobe bez zbunjujućih znakova, mobilni raspored s rukom uvijek vidljivom.

## Ispravljeni bugovi
- **Duelist (4)** nije radio: zamjena se poništavala sortiranjem. Sada se računa pri obračunu (zamjena s kartom iznad sebe).
- **Shapeshifter (5)** je trajno mijenjao vrijednost u 15 i rezultat je ovisio o redoslijedu igrača. Sada je vrijednost dinamična.
- **Executioner (1)** je mogao ukloniti vlastitu kartu; sada samo protivničke nezaštićene.
- **Blood Arena:** preživjela karta je svake runde ponovo donosila +3 bez ijedne nove karte. Nagrada se sada dijeli samo ako je u rundi odigrana nova karta.
- **Kraj runde** modal se nije mogao zatvoriti kod ne-domaćina (zaglavljen ekran). Zamijenjeno panelom s "Spreman" za sve igrače.
- Osvježavanje stranice je izbacivalo igrača iz igre; igrač koji izgubi vezu je blokirao partiju. Riješeno tokenom + auto-igrom.
- Čekaonica: odspojeni igrači su ostajali kao "duhovi" i blokirali mjesta; domaćin koji ode je ostavljao sobu bez vođe.
- Stanje "spreman" dugmeta se moglo razići sa serverom; bonusi za Heir/Squire na kraju igre nisu bili prikazani; Alchemist pojačan na 13 je prikazivan kao Tax Collector; ruku protivnika nije bilo moguće vidjeti, ali su tokeni sada odvojeni od javnog ID-a.
- Sobe se više ne gomilaju u memoriji (automatsko čišćenje).

## Pravila / odluke dizajna
- 3 runde × 3 poteza; skriveni istovremeni odabir, pa redom postavljanje. Lokacije I–III nagrađuju prvih N karata; ostale ostaju.
- Remis u jačini: ranije postavljena karta ima prednost.
- **Novčići ne mogu pasti ispod 0** (nova odluka; negativne nagrade ih samo spuštaju do nule).
- Duelist se zamjenjuje s kartom neposredno iznad sebe (ako je prvi, ne radi ništa).
- Arena remis: svi igrači +1 (kao i ranije).
- Stanje igre je u memoriji servera; restart Rendera briše aktivne sobe (besplatni Render plan "uspava" servis nakon neaktivnosti).

## v2.1 – nadogradnja
- **Black Bazaar pojačan:** svaka karta sada donosi **+2** (umjesto +1), a igrač s **najviše karata** u Bazaaru (min. 2, bez remija) dobija još **+2 monopol bonus**. Vrijednosti se lako mijenjaju u `lib/game.js` (`BAZAAR_PER_CARD`, `BAZAAR_MONOPOLY`).
- **Više animacija:** živa aurora pozadina, svaka lokacija ima vlastiti ambijent (Arena diše crveno, Forgotten Keep treperi kao svijeća, Golden Court i Bazaar sjaje, Bazaar ima lebdeće kovance), rotirajući zlatni rub na lokacijama gdje možeš postaviti kartu, karte se podižu i sjaje pri prelasku mišem, nove karte "padaju" na ploču, novčići se vrte, čestice (kovanci, iskre, krune, vatra) pri obračunu, bannner za monopol.
- Poštuje `prefers-reduced-motion`.
