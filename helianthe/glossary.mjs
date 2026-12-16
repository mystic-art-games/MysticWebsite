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
    local('Phases and timing', 'Fazy i momenty aktywacji')
  ];
  const groups = [
    ['Vision','Adjacent','Connected Flow group'],
    ['Horizon','Archive','Region','Zone','Entity','Terrain layout','Vestige Entity'],
    ['Remove / Transform','Fertilize','Rewild','Reclaim','Create Terrain','Evoke','Place','Shape'],
    ['Crisis','Protect / Unprotect','Lumens','Overload','Route'],
    ['Dawn','Dusk']
  ];
  const labels = {
    Fertilize: ['Użyźnij','użyźnić użyźnienie użyźnianie użyźniać użyźnienia fertilization'],
    Shape: ['Kształtuj','kształtowanie kształtować ukształtuj shaping'],
    Place: ['Umieść','umieszczenie umieścić placement'],
    Evoke: ['Wywołaj','wywołanie wywołać evoking'],
    Reclaim: ['Odzyskaj','odzyskanie odzyskać'],
    'Create Terrain': ['Utwórz Teren','tworzenie terenu utworzyć'],
    'Protect / Unprotect': ['Ochrona','usuń ochronę usuwanie ochrony unprotect','Protection'],
    'Remove / Transform': ['Usuń','usuwanie usunięcie usunąć removal','Remove'],
    Crisis: ['Kryzys','nałóż kryzys usuń kryzys uwolnij'],
    Route: ['Szlak','wytycz szlak wytyczenie szlaku'],
    Lumens: ['Lumeny','lumenów wydaj dodaj lumen']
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
  add(0,'Faction','Frakcja','A group of Patrons with a shared Vision. See Factions for their goals.','Grupa Patronów, których łączy wspólna Wizja. Cele każdej grupy znajdziesz w zakładce Frakcje.','Siewcy Świetliści Przepływowi Strażnicy Snów');
  add(0,'Owner','Właściciel','Terrain belongs to the player whose supply it came from. Taking control of an Entity does not change whose Archive it goes to when removed.','Teren należy do gracza, z którego zapasu pochodzi. Przejęcie Ogniwa nie zmienia tego, do czyjego Archiwum trafi ono po usunięciu.','własność');
  add(0,'Control','Kontrola','Count an Entity for the player who currently controls it when checking a Vision. Its owner may be a different player.','Przy sprawdzaniu Wizji Ogniwo liczy się dla gracza, który je obecnie kontroluje. Jego właścicielem może być drugi gracz.','kontrolujesz kontrolujący');
  add(0,'Entity action','Akcja kartą Ogniwa','Normally once during Play, either evoke an Entity and place it or shape Terrain with it. Events do not use this action.','W fazie Działania możesz standardowo raz wywołać i umieścić Ogniwo albo ukształtować nim Teren. Wydarzenia nie zużywają tej akcji.','akcji akcję');
  add(1,'Terrain','Teren','A card from a separate supply that fills a Zone. Terrain types are Verdant, Flow, Radiance and Vestige. Empty Terrain has no Entity.','Karta z osobnego zapasu, która zajmuje Strefę. Typy Terenu to Zieleń, Przepływ, Blask i Dziedzictwo. Pusty Teren to Teren bez Ogniwa.','zieleń przepływ blask dziedzictwo zapas terenu pusty teren verdant flow radiance vestige');
  add(1,'Event','Wydarzenie','Evoke it from hand, resolve as much as possible once, then put it in its owner’s Archive before playing another card.','Wywołaj Wydarzenie z ręki, jednorazowo rozpatrz jego efekt w możliwym zakresie i odłóż je do Archiwum właściciela przed zagraniem kolejnej karty.','wydarzenia');
  add(1,'Hand','Ręka','Start with five cards. At the end of Dusk, discard down to seven cards.','Zaczynasz z pięcioma kartami. Na koniec Zmierzchu odrzuć nadmiar kart do Archiwum, tak by zostało najwyżej siedem.','ręki limit kart');
  add(2,'Protect','Ochroń','Give an unprotected Zone protection. If it is in Crisis, clear Crisis instead. See Protection for details.','Nadaj Ochronę niechronionej Strefie. Jeśli jest w Kryzysie, zamiast tego usuń Kryzys. Szczegóły znajdziesz pod hasłem „Ochrona”.','ochronić chroń');
  add(2,'Transform','Przekształć','Return the old Terrain to its owner’s supply and replace it from the acting player’s supply. Keep the Entity and Zone state unless instructed otherwise. Remove all Lumens and Routes. Protection does not prevent this.','Zwróć stary Teren do zapasu właściciela i zastąp go Terenem z zapasu gracza wykonującego akcję. Ogniwo i stan Strefy pozostają, chyba że efekt mówi inaczej. Usuń wszystkie Lumeny i Szlaki. Ochrona nie blokuje przekształcenia.','przekształcenie przekształcanie przekształcić transformation');
  add(2,'Move','Przenieś','Move the indicated card or marker to a legal destination. For Crisis and Protection, remove the original marker and apply the state at the destination using its usual rules.','Przenieś wskazaną kartę lub znacznik w dozwolone miejsce. Przy przenoszeniu Kryzysu lub Ochrony usuń stan ze źródła i zastosuj jego zwykłe zasady w docelowej Strefie.','przemieszczenie przeniesienie ruch');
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
