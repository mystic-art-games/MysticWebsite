export function setupGlossary(language, initReferenceList) {
  const pl = language === 'pl';
  const local = (en, polish) => pl ? polish : en;
  const panel = document.querySelector('#glossary-definition');
  const list = document.querySelector('#rules-glossary .item-list');
  const terms = [];
  const categories = [
    local('Core concepts', 'Pojęcia podstawowe'),
    local('Cards and zones', 'Karty i obszary gry'),
    local('Keywords', 'Słowa kluczowe'),
    local('States and resources', 'Stany i zasoby'),
    local('Phases and timing', 'Fazy i momenty aktywacji'),
    local('Lore', 'Pojęcia fabularne')
  ];
  const groups = [
    ['Vision','Adjacent','Flow group'],
    ['Horizon','Archive','Region','Zone','Entity','Terrain layout','Vestige Entity'],
    ['Remove / Transform','Fertilize','Rewild','Reclaim','Create Terrain','Evoke','Place','Shape'],
    ['Crisis','Protect / Unprotect','Lumens','Overload','Route'],
    ['Dawn','Dusk']
  ];
  const labels = {
    Fertilize: ['Użyźnij','użyźnić Użyźnienie użyźnianie użyźniać Użyźnienia fertilization'],
    Shape: ['Kształtuj','kształtowanie kształtować ukształtuj shaping'],
    Place: ['Umieść','umieszczenie umieścić placement'],
    Evoke: ['Wywołaj','wywołanie wywołać evoking'],
    Reclaim: ['Odzyskaj','odzyskanie odzyskać'],
    'Create Terrain': ['Utwórz Teren','tworzenie terenu utworzyć'],
    'Protect / Unprotect': ['Ochrona','usuń Ochronę usuwanie Ochrony unprotect','Protection'],
    'Remove / Transform': ['Usuń','usuwanie usunięcie usunąć removal','Remove'],
    Crisis: ['Kryzys','nałóż Kryzys usuń Kryzys uwolnij'],
    Route: ['Szlak','wytycz szlak wytyczenie szlaku'],
    Lumens: ['Lumeny','Lumenów wytwórz zużyj Lumen']
  };
  for (const dt of panel.querySelectorAll('dt')) {
    const key = dt.dataset.term;
    const [name, aliases = '', english] = labels[key] || [];
    const textContent = (pl ? name : english) || dt.textContent;
    const group = groups.findIndex(items => items.includes(key));
    terms.push({textContent, group, aliases: [key, dt.textContent, aliases].join(' '), body: dt.nextElementSibling});
  }
  function add(group, en, polish, english, polishText, aliases = '') {
    const body = document.createElement('dd');
    body.textContent = local(english, polishText);
    terms.push({textContent: local(en, polish), group, aliases: [en, polish, aliases].join(' '), body});
  }
  add(0,'Patron','Patron','Your chosen character grants an ability and shares the Vision of their faction. Patron abilities do not use your Entity action.','Wybrany Patron ma własną zdolność i wspólną Wizję swojej frakcji. Jego zdolność nie zużywa akcji kartą Ogniwa.');
  add(0,'Faction','Frakcja','A group of Patrons with a shared Vision. See Factions for their goals.','Grupa Patronów, których łączy wspólna Wizja. Cele każdej grupy znajdziesz w zakładce Frakcje.','Siewcy Radianci Przepływowi Strażnicy Snów');
  add(0,'Terrain group','Grupa Terenów','A group includes a Terrain and every Terrain of the same type you can reach through adjacent Terrains of that type. Use the Terrain type to name the group, for example a Verdant group or a Flow group. Routes can also link Flow Terrains as described under Flow group.','Grupę tworzy Teren i wszystkie Tereny tego samego typu, do których można z niego dotrzeć przez sąsiednie Tereny tego typu. Nazwa grupy wskazuje typ Terenu, np. grupa Zieleni lub grupa Przepływu. Tereny Przepływu mogą też łączyć się przez Szlaki zgodnie z zasadą opisaną w haśle „Grupa Przepływu”.','grupa grupy grupie grupa Blasku grupa Dziedzictwa');
  add(0,'Owner','Właściciel','The bottom edge of a Terrain card points toward the player who created or transformed it. That player owns the Terrain. The player who places an Entity owns it. Taking control of an Entity does not change whose Archive it goes to when removed.','Dolna krawędź karty Terenu wskazuje właściciela, czyli gracza, który utworzył lub przekształcił ten Teren. Właścicielem Ogniwa jest gracz, który je umieścił. Przejęcie Ogniwa nie zmienia tego, do czyjego Archiwum trafi ono po usunięciu.','własność');
  add(0,'Control','Kontrola','When you place an Entity, point its bottom edge toward you. You own and control it. If control changes, turn the card toward the new controller. Its owner stays the same. Unless the card says otherwise, an Entity’s Dawn and Dusk effects trigger only during its controller’s turn. Count the Entity for its current controller when checking a Vision.','Gdy umieszczasz Ogniwo, skieruj jego dolną krawędź do siebie. Jesteś jego właścicielem i kontrolujesz je. Jeśli inny gracz przejmie kontrolę, obróć kartę w jego stronę. Właściciel pozostaje ten sam. Efekty Świtu i Zmierzchu Ogniwa aktywują się tylko w turze gracza, który je kontroluje, chyba że karta stanowi inaczej. Przy sprawdzaniu Wizji Ogniwo liczy się dla gracza, który je obecnie kontroluje.','kontrolujesz kontrolujący');
  add(0,'Entity action','Akcja kartą Ogniwa','Normally once during Play, either evoke an Entity and place it or shape Terrain with it. Events do not use this action.','W fazie Działania możesz standardowo raz wywołać i umieścić Ogniwo albo ukształtować nim Teren. Wydarzenia nie zużywają tej akcji.','akcji akcję');
  add(1,'Terrain','Teren','A double-sided card from the shared supply that fills a Zone. The two stacks are Verdant / Flow and Vestige / Radiance. The side facing up determines the type. Empty Terrain has no Entity.','Dwustronna karta ze wspólnej puli, która zajmuje Strefę. W jednym stosie są karty Zieleń / Przepływ, w drugim Dziedzictwo / Blask. Widoczna strona określa typ Terenu. Pusty Teren to Teren bez Ogniwa.','zieleń przepływ blask dziedzictwo wspólna pula terenów stos pusty teren verdant flow radiance vestige');
  add(1,'Center Card','Karta Centralna','One of two markers in the middle two Zones of the third column. Leave it in place under any Terrain. A Zone with only a Center Card is blank.','Jedna z dwóch kart wyznaczających środek Regionu w trzeciej kolumnie. Zostaje na miejscu pod Terenem. Strefa z samą Kartą Centralną jest pusta.','środek regionu karty centralne center cards');
  add(1,'Event','Wydarzenie','Evoke it from hand, resolve as much as possible once, then put it in its owner’s Archive before playing another card.','Wywołaj Wydarzenie z ręki, jednorazowo rozpatrz jego efekt w możliwym zakresie i odłóż je do Archiwum właściciela przed zagraniem kolejnej karty.','wydarzenia');
  add(1,'Hand','Ręka','Start with five cards. At the end of Dusk, discard down to seven cards.','Zaczynasz z pięcioma kartami. Na koniec Zmierzchu odrzuć nadmiar kart do Archiwum, tak by zostało najwyżej siedem.','ręki limit kart');
  add(2,'Generate','Wytwórz','You can generate Lumens only on Radiance Terrain free from Crisis. If the effect does not specify a Terrain, choose one eligible Terrain. Place all the indicated Lumens on it. Resolve Overload if it now holds more than 5 Lumens.','Lumeny możesz wytwarzać tylko na Terenach Blasku wolnych od Kryzysu. Jeśli efekt nie wskazuje Terenu, wybierz jeden dozwolony Teren. Połóż na nim wszystkie wskazane Lumeny. Jeśli jest na nim więcej niż 5 Lumenów, rozpatrz przeciążenie.','wytwórz wytwarzanie generowanie generate Lumens');
  add(2,'Consume','Zużyj','Take the indicated number of Lumens off the specified Terrain to pay for an effect. Losing Lumens does not pay this cost.','Zdejmij wskazaną liczbę Lumenów z określonego Terenu, aby opłacić efekt. Utrata Lumenów nie opłaca tego kosztu.','zużyć zużycie zużywanie consume Lumens');
  add(2,'Protect','Ochroń','Protect a Terrain without Protection. If it is in Crisis, remove Crisis instead. See Protection for details.','Wybierz niechroniony Teren. Jeśli jest w kryzysie, usuń Kryzys. W przeciwnym razie połóż na nim znacznik Ochrony. Szczegóły znajdziesz pod hasłem „Ochrona”.','ochronić chroń');
  add(2,'Transform','Przekształć','Return the old Terrain to its stack. Place the new Terrain from the shared supply in the same Zone with its bottom edge toward you. Keep the Entity unless instructed otherwise. Remove all Lumens and Routes. Transforming either the Terrain or its Entity clears Protection and Crisis from the Terrain. Protection does not prevent transformation.','Odłóż stary Teren na odpowiedni stos. Weź ze wspólnej puli nowy Teren i połóż go w tej samej Strefie dolną krawędzią do siebie. Ogniwo pozostaje na miejscu, chyba że efekt mówi inaczej. Usuń wszystkie Lumeny i Szlaki. Przekształcenie Terenu albo Ogniwa na nim usuwa z tego Terenu Ochronę i Kryzys. Ochrona nie blokuje przekształcenia.','przekształcenie przekształcanie przekształcić transformation');
  add(2,'Move','Przenieś','Move the indicated card or marker to a legal destination. Moving an Entity leaves Protection and Crisis on its original Terrain. To move Protection or Crisis, remove the marker from the source Terrain and apply the usual rules to the new Terrain.','Przenieś wskazaną kartę lub znacznik w dozwolone miejsce. Gdy przenosisz Ogniwo, Ochrona i Kryzys pozostają na dotychczasowym Terenie. Gdy przenosisz znacznik Ochrony lub Kryzysu, zdejmij go z Terenu i zastosuj zwykłe zasady nakładania tego stanu na nowy Teren.','przemieszczenie przeniesienie ruch');
  add(2,'Swap','Zamień miejscami','Exchange the positions of the two targets. Check which cards move with them and which targets are allowed by the effect.','Dwa wskazane cele zajmują nawzajem swoje miejsca. Sprawdź w efekcie, jakie cele możesz wybrać i które karty przenosisz razem z nimi.','zamiana');
  add(2,'Take control','Przejmij','You become the controller of the indicated Entity. Its owner stays the same.','Zaczynasz kontrolować wskazane Ogniwo. Jego właściciel pozostaje ten sam.','przejęcie przejmowanie');
  add(2,'Return','Zwróć','Put the indicated card in the destination named by the effect, such as its owner’s hand.','Odłóż wskazaną kartę w miejsce podane w efekcie, na przykład na rękę właściciela.','zwrot');
  add(2,'Copy','Kopia','Use the selected card as the model for the copy, following the restrictions in the copying effect.','Wybierz kartę spełniającą warunki efektu. Służy ona za wzór dla kopii w zakresie określonym przez ten efekt.','kopiowanie skopiuj');
  add(2,'Reveal','Ujawnij','Show the indicated card to the other player. Follow the effect to determine where the card goes next.','Pokaż wskazaną kartę przeciwnikowi. Dalszy los karty zależy od rozpatrywanego efektu lub akcji.','ujawnienie pokaż');

  add(4,'Play','Działanie','Between Dawn and Dusk, play any number of Events and take up to one Entity action. If you do neither, you may draw one extra card and proceed directly to Dusk.','Między Świtem a Zmierzchem możesz wywołać dowolną liczbę Wydarzeń i wykonać do jednej akcji kartą Ogniwa. Jeśli zrezygnujesz z obu możliwości, możesz dobrać dodatkową kartę i od razu przejść do Zmierzchu.','faza działania');
  add(4,'Reaction','Reakcja','An effect triggered by a specified condition. Resolve reactions before checking both Visions.','Efekt uruchamiany po spełnieniu określonego warunku. Rozpatrz reakcje przed sprawdzeniem obu Wizji.','reakcje');
  add(4,'When Placed','Po umieszczeniu','Resolve after placing the Entity on Terrain. This is the default timing for an Entity effect with no stated timing.','Rozpatrz po umieszczeniu Ogniwa na Terenie. To domyślny moment dla efektu Ogniwa bez wskazanego czasu aktywacji.');
  add(4,'When Revealed','Po ujawnieniu','Resolve after showing the card to the other player.','Rozpatrz po pokazaniu karty przeciwnikowi.');
  add(4,'When Evoked','Po wywołaniu','Resolve when you evoke the Entity from hand, before placing it.','Rozpatrz po wywołaniu Ogniwa z ręki, przed jego umieszczeniem.');
  add(4,'When Shaped','Przy kształtowaniu','Resolve after creating Terrain with the Entity. The Entity stays in the Archive.','Rozpatrz po utworzeniu Terenu za pomocą Ogniwa. Ogniwo pozostaje w Archiwum.','po ukształtowaniu');
  add(4,'When Reclaimed','Po odzyskaniu','Resolve after moving the card from the Archive to the specified destination.','Rozpatrz po przeniesieniu karty z Archiwum do miejsca wskazanego w efekcie.');
  add(4,'When Removed','Po usunięciu','Resolve after removing the indicated card. If Protection prevented removal, the card was not removed.','Rozpatrz po usunięciu wskazanej karty. Jeśli Ochrona powstrzymała usunięcie, warunek nie został spełniony.');
  add(4,'Once per turn','Raz na turę','Use the ability at most once in the specified turn. Once-per-turn Patron abilities refresh at Dawn.','Zdolności możesz użyć najwyżej raz we wskazanej turze. Takie zdolności Patronów odnawiają się o Świcie.');
  add(4,'Until end of turn','Do końca tury','The effect expires after Dusk effects resolve, before discarding down to the hand limit.','Efekt wygasa po rozpatrzeniu efektów Zmierzchu, przed odrzuceniem nadmiaru kart z ręki.');

  const normalize = s => s.toLowerCase().replaceAll('ł','l').normalize('NFD').replace(/\p{M}/gu,'').trim();
  function greenweaveTerm(en, polish, english, polishText, aliases = '') {
    add(5, en, polish, english, polishText, 'Greenweave Siewcy Siewców ' + aliases);
  }
  greenweaveTerm('Sylvarium',
    'Sylwarium',
    'A self-tending forest nursery that Greenweave moves once the young trees can thrive on their own.',
    'Samoczynna szkółka leśna. Gdy młode drzewa radzą już sobie bez opieki, Siewcy przenoszą szkółkę w kolejne miejsce.',
    'Wandering Sylvarium Wędrowne Sylwarium');
  greenweaveTerm('Firstsow',
    'Pierwosiew',
    'The first sowing on bare ground. Hardy pioneer plants bind the soil with their roots, preparing it for later crops.',
    'Pierwszy zasiew na odsłoniętej ziemi. Siewcy wybierają odporne rośliny pionierskie, których korzenie wiążą glebę i przygotowują ją pod kolejne uprawy.',
    'Firstsow Courtyard Dziedziniec Pierwosiewu');
  greenweaveTerm('Genotheca',
    'Genoteka',
    'A living archive of seeds, cuttings and plant tissue. Each sample comes with notes from the growers.',
    'Żywe archiwum nasion, sadzonek i tkanek roślinnych. Do każdej próbki Siewcy dołączają zapiski osób, które opiekowały się rośliną mateczną.');
  greenweaveTerm('Bioweaver',
    'Biotkacz',
    'A specialist who selects plants, fungi and microbes so that each species helps others take root.',
    'Specjalista, który dobiera rośliny, grzyby i drobnoustroje tak, by jedne gatunki ułatwiały innym zasiedlenie danego miejsca.',
    'Biotkacze Bioweavers');
  greenweaveTerm('Floranaut',
    'Floronauta',
    'An explorer who maps unfamiliar habitats and brings samples back to the Genotheca.',
    'Badacz, który wyrusza na wyprawy do nieznanych siedlisk, sporządza ich mapy i przywozi próbki do Genoteki.');
  greenweaveTerm('Rootweave',
    'Korzeniosplot',
    'A network of roots and fungal threads cultivated by Bioweavers to link isolated patches of vegetation.',
    'Sieć korzeni i strzępek grzybni, którą Biotkacze rozwijają między oddzielonymi od siebie skupiskami roślin.');
  greenweaveTerm('Livingsoil',
    'Żywogleba',
    'Soil enriched with communities of microbes chosen to support the roots of a particular crop.',
    'Gleba wzbogacona przez Siewców o zespoły drobnoustrojów dobrane do potrzeb konkretnej uprawy.');
  greenweaveTerm('Phytocradle',
    'Fitokolebka',
    'A germination chamber that adjusts light, heat and humidity as seedlings grow.',
    'Komora do kiełkowania nasion. W miarę wzrostu siewek dostosowuje światło, temperaturę i wilgotność.');
  greenweaveTerm('Seedbot',
    'Siewomat',
    'An autonomous robot that measures soil moisture to choose where and how deep to sow each seed.',
    'Autonomiczny robot siewny. Mierzy wilgotność gleby i na tej podstawie wybiera miejsce oraz głębokość wysiewu każdego nasiona.');
  greenweaveTerm('Bioloom',
    'Biokrosno',
    'An adjustable frame that guides growing shoots into interlocking shapes. Greenweave uses it to grow walls and shelters.',
    'Ruchomy stelaż, który prowadzi rosnące pędy tak, by się przeplatały. Siewcy hodują w ten sposób ściany i zadaszenia.');
  greenweaveTerm('Biobastion',
    'Biobastion',
    'A living barrier grown on a Bioloom. Its woven branches shield young plants from wind and its roots anchor the soil.',
    'Żywa osłona wyhodowana na Biokrośnie. Splecione gałęzie chronią młode rośliny przed wiatrem, a korzenie utrzymują ziemię na miejscu.');
  greenweaveTerm('Ecosounder',
    'Ekosondator',
    'A field specialist who reads soil probes and listens to recordings of birds and insects to track the return of species.',
    'Badacz, który analizuje odczyty sond glebowych i nagrania głosów ptaków oraz owadów. W ten sposób sprawdza, jakie gatunki wracają na badany obszar.',
    'Ecosounders Ekosondatorzy');
  greenweaveTerm('Biodeconstruction',
    'Biodekonstrukcja',
    'Greenweave uses selected fungi and enzymes to break down worn plant-fibre structures and recover their materials.',
    'Siewcy wykorzystują dobrane grzyby i enzymy do rozkładania zużytych konstrukcji z włókien roślinnych i odzyskiwania surowców.');
  greenweaveTerm('Microseeding',
    'Mikrozasiew',
    'Introducing small doses of beneficial microbes into the soil around developing roots.',
    'Wprowadzanie niewielkich porcji pożytecznych drobnoustrojów do gleby wokół rozwijających się korzeni.');
  greenweaveTerm('Biotranslocation',
    'Biotranslokacja',
    'Moving a living community to a new habitat. Greenweave transports plants with the soil, fungi and microbes surrounding their roots.',
    'Przenoszenie zespołu organizmów do nowego siedliska. Siewcy przewożą rośliny wraz z glebą, grzybami i drobnoustrojami otaczającymi korzenie.');

  terms.sort((a,b) => a.textContent.localeCompare(b.textContent,language));
  const controls = document.createElement('div');
  controls.className = 'glossary-controls';
  const search = document.createElement('input');
  search.type = 'search';
  search.placeholder = local('Search terms','Szukaj hasła');
  search.setAttribute('aria-label',search.placeholder);
  const category = document.createElement('select');
  category.setAttribute('aria-label',local('Category','Kategoria'));
  category.add(new Option(local('All categories','Wszystkie kategorie'),''));
  categories.forEach((name,i) => category.add(new Option(name,String(i))));
  controls.append(search,category);
  document.querySelector('#glossary-view .guide-intro').append(controls);
  const title = document.createElement('h3');
  const description = document.createElement('p');
  panel.replaceChildren(title,description);
  function filter() {
    const query = normalize(search.value);
    const matches = terms.filter(term =>
      (!category.value || term.group === Number(category.value)) &&
      normalize(term.textContent + ' ' + term.aliases).includes(query));
    list.replaceChildren();
    list.scrollTop = 0;
    if (!matches.length) {
      title.textContent = local('No matching terms','Brak pasujących haseł');
      description.textContent = local('Change the category or search text.','Zmień kategorię lub treść wyszukiwania.');
      return;
    }
    initReferenceList(list,panel,matches,index => {
      const term = matches[index];
      title.textContent = term.textContent;
      description.replaceChildren(...term.body.cloneNode(true).childNodes);
    });
  }
  search.addEventListener('input',filter);
  category.addEventListener('change',filter);
  filter();
}
