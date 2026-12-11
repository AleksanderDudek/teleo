# Fifteen owner-supplied prayers for the library — design and draft

Owner request, 2026-12-11: "obrób i dodaj te modlitwy". There are 15 prayers in English: two traditional saints'
prayers, the Benedictus, the Serenity Prayer, prayers for joy, healing, friends and love. Each becomes one library text
in English and Polish.

## Decisions

- **Like #141, #155 and #157:** each prayer is a standalone text in `src/content/prayers/{en,pl}.json`, with no series
  prefix and no tag. They get 1–3 needs each, `SEED_VERSION` 20, and DECISIONS #160. Rejected alternatives: a set (#144),
  because they are not parts of one prayer, and core texts, which are for sessions.
- **Edits for speech checking only:**
  - Verse references leave the sentences and go to the note (#132).
  - Long runs are split at their semicolons, so every sentence has 3–40 words.
  - A lone *Amen* is joined to the sentence before it.
  - Quotation marks inside sentences are dropped.
  - No *Amen* is added where the source has none.
  - Each prayer keeps the source's capitalisation of *you/You* for God. Polish always capitalises *Ty/Twój*.
- **Healing (owner's choice):** *Healing Prayer* is rewritten in the first person, so the reader prays for themselves.
  *Prayer for a Sick Friend* stays an intercession for another person, phrased neutrally:
  - EN: *my loved one … they/them*.
  - PL: *ta bliska mi osoba … ona/jej/ją*, a feminine noun that fits anyone.
  - The note tells the reader to say the person's name in their heart.
  - Both notes say *pray alongside medical help, never instead of it*.
- **St John Chrysostom (owner's choice):** modernised (*hast/dost/thee* → *have/do/you*).
- **Titles follow the library's style:** *For …* / *O …*. *A Morning Prayer* and *Modlitwa poranna* already exist, so the
  third prayer is *A Morning Offering* / *Poranne oddanie się Bogu*. The saints' titles keep the saints' names, as the
  Orthodox book does (#138). No other person is named (#134).
- **Polish is our own plain modern rendering**, including the Benedictus. No copyrighted modern translation is quoted
  (#157). Wherever possible a sentence avoids showing the speaker's gender, using infinitives or *kimś, kto*. One sentence
  needs m/f/n variants: the end of the Serenity Prayer (#26).
- **Sources:** the owner supplied them. Some are traditional and in the public domain. Others read as contemporary
  texts, which the owner takes on as in #126.

## The prayers

Each prayer lists its key, its titles, its needs and its note, then numbered sentence pairs: EN first, PL second.

### 1. `*.joy-peace` — For Joy and Inner Peace / O radość i wewnętrzny pokój
Needs: `peace`, `anxiety`, `sadness`.
Note EN: Verses in it: Psalm 143:4; Luke 21:19; Proverbs 4:23; Psalm 34:17-18.
Note PL: Wersety w niej: Ps 143,4; Łk 21,19; Prz 4,23; Ps 34,18-19.

1. Lord, help me to live in Your joy and peace.
   Panie, pomóż mi żyć w Twojej radości i pokoju.
2. Give me strength and understanding to resist anxiety, anger, envy, depression, bitterness, hopelessness, loneliness, fear and guilt.
   Daj mi siłę i zrozumienie, by opierać się niepokojowi, gniewowi, zazdrości, przygnębieniu, goryczy, beznadziei, samotności, lękowi i poczuciu winy.
3. Rescue me when my spirit is overwhelmed within me; my heart within me is distressed.
   Ratuj mnie, gdy mój duch we mnie słabnie, a serce we mnie drży z niepokoju.
4. I refuse to let my life be brought down by negative emotions such as these.
   Nie pozwolę, by takie negatywne emocje przygniatały moje życie.
5. When I am tempted to give in to them, show me Your Truth.
   Gdy przychodzi pokusa, by im ulec, pokaż mi swoją Prawdę.
6. You have said in Your Word that by our patience we can possess our souls.
   Powiedziałeś w swoim Słowie, że przez cierpliwość posiądziemy nasze dusze.
7. Give me patience so I can do that.
   Daj mi cierpliwość, by tak się stało.
8. Help me to keep my heart with all diligence, for I know that out of it spring the issues of life.
   Pomóż mi strzec mojego serca z całą pilnością, bo wiem, że z niego wypływają źródła życia.
9. The righteous cry out, and the Lord hears, and delivers them out of all their troubles.
   Sprawiedliwi wołają, a Pan ich słyszy i wybawia ze wszystkich ich utrapień.
10. The Lord is near to those who have a broken heart, and saves such as have a contrite spirit.
    Pan jest blisko tych, którzy mają złamane serce, i ratuje tych, których duch jest skruszony.

### 2. `*.gods-power` — For God's Power in My Life / O Bożą moc w moim życiu
Needs: `breakthrough`, `faith`. No note.

1. Father, I need your power in my life.
   Ojcze, potrzebuję Twojej mocy w moim życiu.
2. I face impossible circumstances and am desperate for a miracle.
   Stoję wobec niemożliwych okoliczności i rozpaczliwie potrzebuję cudu.
3. Would you show me your power in my life today?
   Czy pokażesz mi dziś swoją moc w moim życiu?
4. God, for those who have a small view of you, help them to find comfort in the knowledge of how mighty and enormous you actually are.
   Boże, tym, którzy mają o Tobie małe wyobrażenie, pomóż znaleźć pocieszenie w poznaniu, jak potężny i ogromny naprawdę jesteś.
5. Thank you for sending your Son.
   Dziękuję Ci, że posłałeś swojego Syna.
6. It is in the all-powerful name of Jesus that I pray, amen.
   Modlę się we wszechmocnym imieniu Jezusa, amen.

### 3. `*.morning-offering` — A Morning Offering / Poranne oddanie się Bogu
Needs: `morning`, `closeness`. No note.

1. Dear Lord, I give You my hands to do Your work.
   Panie, oddaję Ci moje ręce, by wykonywały Twoje dzieło.
2. I give You my feet to go Your way.
   Oddaję Ci moje nogi, by szły Twoją drogą.
3. I give You my eyes to see as You see.
   Oddaję Ci moje oczy, by widziały tak, jak Ty widzisz.
4. I give You my tongue to speak Your words.
   Oddaję Ci mój język, by mówił Twoje słowa.
5. I give You my mind that You may think in me.
   Oddaję Ci mój umysł, abyś Ty myślał we mnie.
6. I give You my spirit that You may pray in me.
   Oddaję Ci mojego ducha, abyś Ty modlił się we mnie.
7. Above all, I give You my heart that You may love in me — love the Father and love all humankind.
   Nade wszystko oddaję Ci moje serce, abyś Ty kochał we mnie — kochał Ojca i kochał wszystkich ludzi.
8. I give You my whole self, Lord, that You may grow in me, so that it is You who lives, works and prays in me. Amen.
   Oddaję Ci siebie całkowicie, Panie, abyś wzrastał we mnie, tak by to Ty żył, działał i modlił się we mnie. Amen.

### 4. `*.pleasing-to-god` — For a Life Pleasing to God / O życie miłe Bogu
Needs: `wisdom`, `holiness`, `traditional`. No note.

1. Grant, O merciful God, that I may ardently desire, carefully examine, truly know and perfectly fulfil those things that are pleasing to You, and to the praise and glory of Your holy name.
   Daj mi, miłosierny Boże, gorąco pragnąć, starannie badać, prawdziwie poznawać i doskonale wypełniać to, co Tobie się podoba, na chwałę i cześć Twojego świętego imienia.
2. Direct my life, O my God, and grant that I may know what You would have me do, and fulfil it as is necessary and profitable to my soul.
   Kieruj moim życiem, mój Boże, i daj mi poznać, czego ode mnie chcesz, i wypełnić to tak, jak potrzeba i jak służy mojej duszy.
3. Grant me, O Lord my God, that I may not be found wanting in prosperity or in adversity, and that I may not be lifted up by the one nor cast down by the other.
   Daj mi, Panie, mój Boże, wierność w pomyślności i w przeciwnościach, aby pierwsza mnie nie wynosiła, a druga nie przygnębiała.
4. May I find joy in nothing but what leads to You, and sorrow in nothing but what leads away from You.
   Niech nic mnie nie cieszy poza tym, co prowadzi do Ciebie, i nic nie smuci poza tym, co od Ciebie oddala.
5. May I seek to please no one, nor fear to displease anyone, save only You.
   Niech nie zabiegam o niczyje uznanie i nie lękam się niczyjej niechęci — poza Twoją.
6. Grant me, O Lord God, a vigilant heart that no subtle speculation may ever lead me from You.
   Daj mi, Panie Boże, serce czujne, którego żadne przemyślne rozważania nie odciągną od Ciebie.
7. A noble heart that no unworthy affection may draw me from You.
   Serce szlachetne, którego żadne niegodne przywiązanie nie oderwie od Ciebie.
8. An upright heart that no evil purpose may turn me from You.
   Serce prawe, którego żaden zły zamiar nie odwróci od Ciebie.
9. Give me a steadfast heart that no tribulation may shatter, and a free heart that no violent affection may claim as its own.
   Daj mi serce niezłomne, którego żadne utrapienie nie złamie, i serce wolne, którym nie zawładnie żadna gwałtowna namiętność.
10. And finally, grant me, O Lord my God, a mind to know You, diligence to seek You, wisdom to find You.
    I wreszcie daj mi, Panie, mój Boże, umysł, który Cię pozna, gorliwość, która Cię szuka, i mądrość, która Cię znajdzie.
11. Give me a way of life pleasing to You, and perseverance to trust and await You in confidence that I shall embrace You at the last. Amen.
    Daj mi życie, które Ci się podoba, i wytrwałość, by Ci ufać i czekać na Ciebie w nadziei, że na końcu Cię obejmę. Amen.

### 5. `*.good-humour` — For Good Humour / O dobry humor
Needs: `thanksgiving`, `peace`, `traditional`. No note.

1. Grant me, O Lord, good digestion, and also something to digest.
   Panie, daj mi dobre trawienie, a także coś do strawienia.
2. Grant me a healthy body, and the necessary good humour to maintain it.
   Daj mi zdrowe ciało i tyle dobrego humoru, ile trzeba, by je zachować.
3. Grant me a simple soul that knows to treasure all that is good, that doesn't frighten easily at the sight of evil, but rather finds the means to put things back in their place.
   Daj mi prostą duszę, która umie cenić wszystko, co dobre, nie przeraża się łatwo widokiem zła, lecz znajduje sposób, by postawić wszystko z powrotem na swoim miejscu.
4. Give me a soul that knows not boredom, grumbles, sighs and laments, nor excess of stress because of that obstructing thing called I.
   Daj mi duszę, która nie zna nudy, narzekań, westchnień i lamentów ani nadmiaru stresu z powodu tej przeszkody, którą jest moje ja.
5. Grant me, O Lord, a good sense of humour.
   Panie, daj mi dobre poczucie humoru.
6. Allow me the grace to be able to take a joke, to discover in life a bit of joy, and to be able to share it with others.
   Daj mi łaskę rozumienia żartu, odkrywania w życiu odrobiny radości i dzielenia się nią z innymi.

### 6. `*.benedictus` — The Benedictus: the Song of Zechariah / Benedictus: Pieśń Zachariasza
Needs: `traditional`, `scripture`, `morning`.
Note EN: The song of Zechariah at the birth of his son John (Luke 1:68-79), prayed in the morning, with the Glory Be.
Note PL: Pieśń Zachariasza po narodzeniu jego syna Jana (Łk 1,68-79), odmawiana rano, z „Chwała Ojcu”.
The Glory Be is one sentence here: said as two, it would make this text a copy of the core *Glory Be* for the duplicate check (#130).

1. Blessed be the Lord God of Israel, for he has visited his people and redeemed them.
   Błogosławiony Pan, Bóg Izraela, bo nawiedził swój lud i go odkupił.
2. He has raised up for us a horn of salvation in the house of David his servant, as he spoke through the mouth of his holy ones, his prophets from ages past.
   Wzbudził nam róg zbawienia w domu Dawida, swego sługi, jak zapowiedział ustami swoich świętych, swoich proroków od dawnych wieków.
3. To grant salvation from our foes and from the hand of all who hate us, showing mercy to our fathers, remembering his holy covenant, the oath he swore to Abraham our father.
   By dać nam ocalenie od naszych wrogów i z ręki wszystkich, którzy nas nienawidzą, okazać miłosierdzie naszym ojcom i wspomnieć na swoje święte przymierze, na przysięgę złożoną Abrahamowi, naszemu ojcu.
4. To grant that, freed from the hand of our foes, we may serve him without fear in holiness and righteousness all the days of our life.
   By dać nam, wyzwolonym z ręki wrogów, służyć Mu bez lęku w świętości i sprawiedliwości po wszystkie dni naszego życia.
5. And you, little child, will be called the Prophet of the Most High, for you will go before the Lord to make ready his ways.
   A ty, dziecię, zwać się będziesz prorokiem Najwyższego, bo pójdziesz przed Panem przygotować Jego drogi.
6. To grant knowledge of salvation to his people by the forgiveness of their sins.
   By dać Jego ludowi poznanie zbawienia przez odpuszczenie grzechów.
7. Through the tender mercy of our God, the Dawn from on high will visit us.
   Przez serdeczne miłosierdzie naszego Boga nawiedzi nas Jutrzenka z wysoka.
8. To shine on those who sit in darkness and those in the shadow of death, to guide our feet into the way of peace.
   By zajaśnieć tym, którzy siedzą w ciemności i w cieniu śmierci, i skierować nasze stopy na drogę pokoju.
9. Glory be to the Father and to the Son and to the Holy Spirit, as it was in the beginning, is now, and ever shall be, world without end. Amen.
   Chwała Ojcu i Synowi, i Duchowi Świętemu, jak była na początku, teraz i zawsze, i na wieki wieków. Amen.

### 7. `*.healing-in-illness` — For Healing in Illness / O uzdrowienie w chorobie
First person, as the owner chose. Needs: `healing`, `strength`.
Note EN: Psalm 107:20. A prayer for yourself; to pray for someone else, see *For a Loved One Who Is Ill*. Pray alongside medical help, never instead of it.
Note PL: Ps 107,20. Modlitwa za siebie; za kogoś innego — *Za chorą bliską osobę*. Módl się obok pomocy lekarskiej, nigdy zamiast niej.

1. Dear Lord of mercy and Father of comfort, you are the One I turn to for help in moments of weakness and times of need.
   Panie miłosierdzia i Ojcze wszelkiej pociechy, to do Ciebie zwracam się po pomoc w chwilach słabości i w czasie potrzeby.
2. I ask you to be with me in this illness.
   Proszę Cię, bądź ze mną w tej chorobie.
3. Your Word says that you send out your Word and heal.
   Twoje Słowo mówi, że posyłasz swoje Słowo i uzdrawiasz.
4. So then, please send your healing Word to me.
   Ześlij mi więc, proszę, swoje uzdrawiające Słowo.
5. In the name of Jesus, drive out all infirmity and sickness from my body.
   W imię Jezusa wypędź z mojego ciała wszelką niemoc i chorobę.
6. Dear Lord, I ask you to turn this weakness into strength, suffering into compassion, sorrow into joy, and pain into comfort for others.
   Panie, proszę Cię, przemień tę słabość w siłę, cierpienie we współczucie, smutek w radość, a ból w pociechę dla innych.
7. May I trust in your goodness and hope in your faithfulness, even in the middle of this suffering.
   Pozwól mi ufać Twojej dobroci i mieć nadzieję w Twojej wierności, nawet pośród tego cierpienia.
8. Let me be filled with patience and joy in your presence as I wait for your healing touch.
   Napełnij mnie cierpliwością i radością w Twojej obecności, gdy czekam na Twój uzdrawiający dotyk.
9. Please restore me to full health, dear Father.
   Przywróć mi, proszę, pełne zdrowie, dobry Ojcze.
10. Remove all fear and doubt from my heart by the power of your Holy Spirit, and may you, Lord, be glorified through my life.
    Usuń z mojego serca wszelki lęk i zwątpienie mocą Twojego Ducha Świętego, i niech moje życie, Panie, przynosi Ci chwałę.
11. As you heal and renew me, Lord, may I bless and praise you.
    Gdy mnie uzdrawiasz i odnawiasz, Panie, niech Cię błogosławię i wysławiam.
12. All of this I pray in the name of Jesus Christ. Amen.
    O to wszystko modlę się w imię Jezusa Chrystusa. Amen.

### 8. `*.sick-loved-one` — For a Loved One Who Is Ill / Za chorą bliską osobę
Neutral, as the owner chose. Needs: `healing`, `home`.
Note EN: For someone you love who is ill: where the prayer says “my loved one”, say their name in your heart. The prayer for healing it speaks of is James 5:14-16. Pray alongside medical help, never instead of it.
Note PL: Za chorą osobę, którą kochasz: tam, gdzie modlitwa mówi „ta bliska mi osoba”, wymień w sercu jej imię. Modlitwa o uzdrowienie, o której mówi, to Jk 5,14-16. Módl się obok pomocy lekarskiej, nigdy zamiast niej.

1. Dear Lord, you know my loved one so much better than I do.
   Panie, Ty znasz tę bliską mi osobę o wiele lepiej niż ja.
2. You know their sickness and the burden they carry, and you also know their heart.
   Znasz jej chorobę i ciężar, który dźwiga, i znasz też jej serce.
3. Lord, I ask you to be with my loved one now as you work in their life.
   Panie, proszę Cię, bądź teraz z nią, gdy działasz w jej życiu.
4. Lord, let your will be done in my loved one's life.
   Panie, niech Twoja wola dzieje się w życiu tej bliskiej mi osoby.
5. If there is a sin that needs to be confessed and forgiven, please help them to see their need and confess.
   Jeśli jest grzech, który trzeba wyznać i który ma zostać przebaczony, pomóż jej dostrzec tę potrzebę i go wyznać.
6. Lord, I pray for my loved one just as your Word tells me to pray, for healing.
   Panie, modlę się za nią tak, jak uczy mnie Twoje Słowo — o uzdrowienie.
7. I believe you hear this earnest prayer from my heart and that it is powerful because of your promise.
   Wierzę, że słyszysz tę gorącą modlitwę mojego serca i że ma ona moc dzięki Twojej obietnicy.
8. I have faith in you, Lord, to heal my loved one, but I also trust in the plan you have for their life.
   Wierzę, Panie, że możesz ją uzdrowić, ale ufam też planowi, jaki masz dla jej życia.
9. Lord, I don't always understand your ways.
   Panie, nie zawsze rozumiem Twoje drogi.
10. I don't know why my loved one has to suffer, but I trust you.
    Nie wiem, dlaczego ta bliska mi osoba musi cierpieć, ale ufam Ci.
11. I ask that you look with mercy and grace toward my loved one.
    Proszę, spójrz na nią z miłosierdziem i łaską.
12. Nourish their spirit and soul in this time of suffering and comfort them with your presence.
    Karm jej ducha i duszę w tym czasie cierpienia i pocieszaj ją swoją obecnością.
13. Let my loved one know you are there with them through this difficulty.
    Daj jej poznać, że jesteś przy niej w tej trudności.
14. Give them strength.
    Daj jej siłę.
15. And may you, through this difficulty, be glorified in their life and also in mine.
    I niech przez tę trudność zostaniesz uwielbiony w jej życiu, a także w moim.

### 9. `*.st-francis` — Prayer of Saint Francis / Modlitwa świętego Franciszka
Needs: `peace`, `traditional`. No note.

1. Lord, make me an instrument of your peace.
   Panie, uczyń mnie narzędziem Twojego pokoju.
2. Where there is hatred, let me sow love; where there is injury, pardon; where there is doubt, faith.
   Tam, gdzie jest nienawiść, pozwól mi siać miłość; gdzie krzywda — przebaczenie; gdzie zwątpienie — wiarę.
3. Where there is despair, hope; where there is darkness, light; and where there is sadness, joy.
   Gdzie rozpacz — nadzieję; gdzie ciemność — światło; a gdzie smutek — radość.
4. O Divine Master, grant that I may not so much seek to be consoled as to console; to be understood as to understand; to be loved as to love.
   O Boski Mistrzu, daj mi nie tyle szukać pocieszenia, co pocieszać; nie tyle zrozumienia, co rozumieć; nie tyle miłości, co kochać.
5. For it is in giving that we receive; it is in pardoning that we are pardoned; and it is in dying that we are born to eternal life. Amen.
   Bo dając, otrzymujemy; przebaczając, dostępujemy przebaczenia; a umierając, rodzimy się do życia wiecznego. Amen.

### 10. `*.st-chrysostom` — Prayer of Saint John Chrysostom / Modlitwa świętego Jana Chryzostoma
Modernised, as the owner chose. Needs: `church`, `traditional`.
Note EN: An old prayer for praying together, standing on Matthew 18:19-20.
Note PL: Dawna modlitwa do wspólnego odmawiania, oparta na Mt 18,19-20.

1. Almighty God, you have given us grace at this time with one accord to make our common supplications to you.
   Boże wszechmogący, dałeś nam łaskę, abyśmy w tej chwili jednomyślnie zanosili do Ciebie wspólne prośby.
2. And you promise that when two or three are gathered together in your Name, you will grant their requests.
   I obiecujesz, że gdy dwóch albo trzech zgromadzi się w Twoje imię, spełnisz ich prośby.
3. Fulfil now, O Lord, the desires and petitions of your servants, as may be best for them.
   Spełnij teraz, Panie, pragnienia i prośby swoich sług, tak jak będzie dla nich najlepiej.
4. Grant us in this world knowledge of your truth, and in the world to come life everlasting. Amen.
   Daj nam na tym świecie poznanie Twojej prawdy, a w świecie przyszłym życie wieczne. Amen.

### 11. `*.serenity` — The Serenity Prayer / Modlitwa o pogodę ducha
Needs: `peace`, `traditional`, `addiction`. No note.

1. God, grant me the serenity to accept the things I cannot change, the courage to change the things I can, and the wisdom to know the difference.
   Boże, użycz mi pogody ducha, by przyjąć to, czego nie mogę zmienić, odwagi, by zmieniać to, co mogę, i mądrości, by odróżnić jedno od drugiego.
2. Living one day at a time, enjoying one moment at a time, accepting hardships as the pathway to peace.
   Żyć jednym dniem naraz, cieszyć się jedną chwilą naraz, przyjmować trudności jako drogę do pokoju.
3. Taking, as He did, this sinful world as it is, not as I would have it.
   Przyjmować, tak jak On, ten grzeszny świat takim, jaki jest, a nie takim, jakim chcę go widzieć.
4. Trusting that He will make all things right if I surrender to His will.
   Ufać, że On wszystko naprawi, jeśli poddam się Jego woli.
5. That I may be reasonably happy in this life and supremely happy with Him forever in the next. Amen.
   m: Abym był rozsądnie szczęśliwy w tym życiu i w pełni szczęśliwy z Nim na zawsze w przyszłym. Amen.
   f: Abym była rozsądnie szczęśliwa w tym życiu i w pełni szczęśliwa z Nim na zawsze w przyszłym. Amen.
   n: By moje szczęście w tym życiu było rozsądne, a z Nim w przyszłym — pełne i wieczne. Amen.

### 12. `*.genuine-friends` — For Genuine Friends / O szczerych przyjaciół
Needs: `grief` (*Grief & loneliness*), `favor` (*Favor & open doors*). No note.

1. Lord, you know my heart and how much I value real connection.
   Panie, Ty znasz moje serce i wiesz, jak bardzo cenię prawdziwą więź z ludźmi.
2. Please bring genuine, kind and trustworthy friends into my life.
   Proszę, przyprowadź do mojego życia przyjaciół szczerych, życzliwych i godnych zaufania.
3. Open doors for me to meet people who share my values, where we can encourage one another, laugh together and show up through hard seasons.
   Otwieraj mi drzwi do ludzi, którzy mają te same wartości, by wzajemnie dodawać sobie otuchy, razem się śmiać i trwać przy sobie w trudnych czasach.
4. Help me heal from any past hurts, stay open-hearted, and become a good friend myself.
   Pomóż mi uleczyć dawne zranienia, zachować otwarte serce i stać się dla kogoś prawdziwym oparciem.
5. Give me patience and peace as I trust your timing. Amen.
   Daj mi cierpliwość i pokój, gdy zdaję się na Twój czas. Amen.

### 13. `*.real-love` — To Find Real Love / O prawdziwą miłość
Needs: `spouse`. No note.

1. Loving God, guide my steps and open my heart to a love that is genuine, patient and true.
   Kochający Boże, prowadź moje kroki i otwórz moje serce na miłość szczerą, cierpliwą i prawdziwą.
2. Help me let go of fear, old hurts and rushing, so I can recognize a partner who brings peace, mutual respect and kindness.
   Pomóż mi porzucić lęk, dawne zranienia i pośpiech, by rozpoznać osobę, która wniesie pokój, wzajemny szacunek i życzliwość.
3. Shape me into someone who loves with honesty and grace, and bring the right person into my life at the right time. Amen.
   Uczyń mnie kimś, kto kocha szczerze i z łaską, i przyprowadź do mojego życia właściwą osobę we właściwym czasie. Amen.

### 14. `*.true-friendships` — For True Friendships When I Feel Alone / O prawdziwe przyjaźnie w samotności
Needs: `grief`, `forgiveness` (*Forgiveness & hurts*). No note.

1. Loving God, you know the ache of wanting real connection and the weight of past disappointments or loneliness.
   Kochający Boże, Ty znasz ból pragnienia prawdziwej bliskości i ciężar dawnych rozczarowań czy samotności.
2. Heal any old hurts in my heart, and give me the wisdom to recognize people who are kind, trustworthy and genuine.
   Ulecz dawne zranienia w moim sercu i daj mi mądrość, by rozpoznawać ludzi życzliwych, godnych zaufania i szczerych.
3. Open my eyes to opportunities to meet people who share my values, and give me the courage to show up openly and honestly.
   Otwórz mi oczy na okazje do spotkania ludzi, którzy mają te same wartości, i daj mi odwagę, by wychodzić do nich otwarcie i szczerze.
4. Help me also become the kind of friend I hope to find — someone who listens well, forgives easily and stays steady through hard seasons.
   Pomóż mi też stać się dla innych tym, kogo pragnę spotkać — kimś, kto dobrze słucha, łatwo przebacza i trwa przy innych w trudnych czasach.
5. Until the right friendships grow, remind me that I am not forgotten, and help me trust your timing. Amen.
   Zanim wyrosną właściwe przyjaźnie, przypominaj mi, że Ty o mnie nie zapominasz, i pomóż mi ufać Twojemu czasowi. Amen.

### 15. `*.soulmate` — For True Love and a Soulmate / O miłość i bratnią duszę
Needs: `spouse`. No note.

1. Loving God, you know the deepest hopes of my heart.
   Kochający Boże, Ty znasz najgłębsze nadzieje mojego serca.
2. Help me grow in patience, kindness and self-love as I prepare for a meaningful partnership.
   Pomóż mi wzrastać w cierpliwości, życzliwości i zdrowej miłości do siebie, gdy przygotowuję się do wartościowego związku.
3. Heal any old hurts or fears that keep me from opening up, and give me clear eyes to recognize genuine care and shared values.
   Ulecz dawne zranienia i lęki, które nie pozwalają mi się otworzyć, i daj mi jasne spojrzenie, by rozpoznać prawdziwą troskę i wspólne wartości.
4. Guide me to the right person in your own timing, and help us build a relationship rooted in mutual respect, peace and joy. Amen.
   Poprowadź mnie do właściwej osoby w Twoim czasie i pomóż nam zbudować związek oparty na wzajemnym szacunku, pokoju i radości. Amen.

## Done when

- All 15 texts are in both chunks, sentence for sentence.
- The content tests pass: 3–40 words, no digits, no brackets, known needs, no duplicates, no public names.
- `SEED_VERSION` is 20, and DECISIONS #160 and the CHANGELOG are written.
- The library e2e expectations that depend on content (need counts, search order) are recomputed, and the full e2e suite
  is green.
