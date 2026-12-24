/** Rule section. Each example: played card, cards on the table or in hand, caption, points. */
export interface Section { title: string; text: string; ex: [string, string, string, string?][] }
export type Lang = 'fr' | 'en' | 'ar';

const fr = {
  play: 'Jouer', resume: 'Reprendre la partie', newGame: 'Nouvelle partie', rules: 'Règles', close: 'Fermer',
  players: 'Joueurs', duel: '1 contre 1', teams: '2 contre 2', level: 'Niveau',
  easy: 'Facile', normal: 'Moyen', hard: 'Difficile', target: 'Partie en', points: 'points',
  you: 'Vous', us: 'Nous', them: 'Eux', yourTurn: 'À vous de jouer', tapAgain: 'Touchez encore', swipe: 'Glissez une carte',
  turnOf: (n: string) => `${n} joue`, dealing: 'Distribution', cards: 'cartes', left: 'cartes à distribuer',
  soundOn: 'Couper le son', soundOff: 'Activer le son', home: 'Accueil', language: 'Langue',
  roundDone: (n: number) => `Fin de la manche ${n}`, taken: 'Cartes prises', bonus: 'Bonus de cartes', total: 'Total',
  nextRound: 'Manche suivante', won: 'Partie gagnée', lost: 'Partie perdue', again: 'Rejouer',
  record: (w: number, l: number) => `Bilan : ${w} gagnées, ${l} perdues`,
  ronda: 'Ronda', tringa: 'Tringa', missa: 'Missa', c1: 'Darba', c5: 'Darba ×2', c10: 'Darba ×3',
  on: {
    withFriends: 'Avec des amis', friends: 'Jouer avec des amis', invited: 'Vous êtes invité', name: 'Votre nom', create: 'Créer une table', opening: 'Ouverture…', or: 'ou', code: 'Code de la table', join: 'Rejoindre',
    openFailed: 'La table n’a pas pu s’ouvrir. Vérifiez la connexion et réessayez.', connecting: 'Connexion à la table…', reconnecting: 'Connexion coupée, on vous reconnecte…',
    inviteText: 'Viens jouer à la Ronda avec moi :', computer: 'Ordinateur', host: 'Hôte', here: 'Prêt', away: 'Hors ligne', sit: 'S’asseoir ici', table: 'Votre table',
    copied: 'Lien copié', face: 'Avatar', share: 'Partager', start: 'Commencer', waitHost: 'L’hôte va lancer la partie', fill: 'L’ordinateur joue sur les places vides', leave: 'Quitter la table',
    leaveAsk: 'Quitter la table ? L’ordinateur jouera à votre place.', stay: 'Rester', waitOthers: 'En attente des autres…', say: 'Dire quelque chose',
    missing: 'Cette table n’existe plus. Demandez un nouveau lien.', full: 'Cette table est complète.', replaced: 'La partie continue dans un autre onglet.',
    phrases: { salam: 'Salam !', mezyan: 'Mezyan !', hhh: 'Hhhhh', zreb: 'Zreb chwiya', darba: 'Hak l’darba !', gg: 'Bravo !' } as Record<string, string>,
  },
  deck: 'Cartes', maroc: 'Marocaines', classic: 'Classiques', loading: 'Préparation des cartes',
  settings: 'Réglages', done: 'Terminé', hints: 'Montrer les cartes qui prennent', oneTap: 'Jouer en une seule touche', comfort: 'Confort', freeSeat: 'Place libre', orComputer: 'Sinon, l’ordinateur', last: 'Dernière carte', rondaT: 'Ronda, tringa', needName: 'Écrivez d’abord votre nom',
  tableRules: 'Règles de la table', optLast: 'Dernière carte du donneur (l9a3a)', optFour: '4 cartes à la première donne (à quatre)',
  nothing: 'Posez une carte', canDarba: 'Darba possible !', dealer: 'Donneur', lastDeal: 'Dernière donne',
  king: 'Au roi !', ace: 'À l’as !', none: 'Rien ramassé !',
  intro: 'Prenez les cartes de la table et arrivez le premier à 21 ou 41 points.',
  credit: 'Cartes : 12 dessins restaurés d’un jeu marocain traditionnel, les 28 autres composés dans le même style. Jeu classique : Basquetteur, Wikimedia Commons, licence CC BY-SA 3.0, fond et format adaptés.',
  sections: [
    { title: 'Prendre', text: 'Jouez une carte. Elle prend la carte de même valeur, puis toutes celles qui suivent sans trou. Après le 7 vient le 10. Sans carte égale, la vôtre reste sur la table.', ex: [['swords-05', 'clubs-05 clubs-06 swords-07 coins-10', 'Le 5 prend 5, 6, 7 et 10']] },
    { title: 'Darba', text: 'Prenez la carte que le joueur précédent vient de poser. Il peut répondre avec la même valeur : il reprend tout, et votre point est annulé.', ex: [['clubs-07', 'swords-07', 'Darba', '+1'], ['coins-07', 'swords-07 clubs-07', 'Darba ×2, bkhamsa', '+5'], ['cups-07', 'swords-07 clubs-07 coins-07', 'Darba ×3, bachra', '+10']] },
    { title: 'Missa', text: 'Videz la table en une seule prise. Avec une darba, les points s’ajoutent : 2, 6 ou 11.', ex: [['coins-10', 'cups-10 clubs-11 swords-12', 'La table est vide', '+1']] },
    { title: 'Ronda et tringa', text: 'Annoncées à la donne, comptées quand les mains sont vides. La plus forte prend les points de toutes. Une tringa bat toujours une ronda.', ex: [['', 'cups-11 clubs-11', 'Ronda, une paire', '+1'], ['', 'coins-04 clubs-04 swords-04', 'Tringa, un brelan', '+5']] },
    { title: 'La dernière carte', text: 'La toute dernière carte du donneur doit prendre. Avec un 12, son camp gagne 5 points. Avec un 1, ou s’il ne prend rien, l’autre camp gagne 5 points. Elle ne donne jamais de missa.', ex: [['swords-12', 'coins-12', 'Au roi, pour le donneur', '+5'], ['cups-01', 'clubs-01', 'À l’as, pour l’adversaire', '+5']] },
    { title: 'Fin de la manche', text: 'Le dernier à avoir pris ramasse le reste. Chaque carte au-delà de 20 vaut 1 point. Une darba qui fait gagner attend un tour : le joueur suivant peut encore répondre.', ex: [] },
  ] as Section[],
};
export type Dict = typeof fr;

const en: Dict = {
  play: 'Play', resume: 'Resume game', newGame: 'New game', rules: 'Rules', close: 'Close',
  players: 'Players', duel: '1 against 1', teams: '2 against 2', level: 'Level',
  easy: 'Easy', normal: 'Medium', hard: 'Hard', target: 'Play to', points: 'points',
  you: 'You', us: 'Us', them: 'Them', yourTurn: 'Your turn', tapAgain: 'Tap again', swipe: 'Swipe a card up',
  turnOf: (n) => `${n} is playing`, dealing: 'Dealing', cards: 'cards', left: 'cards left to deal',
  soundOn: 'Turn sound off', soundOff: 'Turn sound on', home: 'Home', language: 'Language',
  roundDone: (n) => `Round ${n} finished`, taken: 'Cards taken', bonus: 'Card bonus', total: 'Total',
  nextRound: 'Next round', won: 'You won', lost: 'You lost', again: 'Play again',
  record: (w, l) => `Record: ${w} won, ${l} lost`,
  ronda: 'Ronda', tringa: 'Tringa', missa: 'Missa', c1: 'Darba', c5: 'Darba ×2', c10: 'Darba ×3',
  on: {
    withFriends: 'With friends', friends: 'Play with friends', invited: 'You are invited', name: 'Your name', create: 'Create a table', opening: 'Opening…', or: 'or', code: 'Table code', join: 'Join',
    openFailed: 'The table could not be opened. Check your connection and try again.', connecting: 'Connecting to the table…', reconnecting: 'Connection lost, reconnecting…',
    inviteText: 'Come and play Ronda with me:', computer: 'Computer', host: 'Host', here: 'Ready', away: 'Offline', sit: 'Sit here', table: 'Your table',
    copied: 'Link copied', face: 'Avatar', share: 'Share', start: 'Start', waitHost: 'The host will start the match', fill: 'The computer plays the empty chairs', leave: 'Leave table',
    leaveAsk: 'Leave the table? The computer will play for you.', stay: 'Stay', waitOthers: 'Waiting for the others…', say: 'Say something',
    missing: 'This table no longer exists. Ask for a new link.', full: 'This table is full.', replaced: 'The match continues in another tab.',
    phrases: { salam: 'Salam!', mezyan: 'Mezyan!', hhh: 'Hhhhh', zreb: 'Zreb chwiya', darba: 'Hak l’darba!', gg: 'Bravo!' },
  },
  deck: 'Cards', maroc: 'Moroccan', classic: 'Classic', loading: 'Getting the cards ready',
  settings: 'Settings', done: 'Done', hints: 'Show cards that can take', oneTap: 'Play with a single tap', comfort: 'Comfort', freeSeat: 'Free seat', orComputer: 'Or the computer', last: 'Last card', rondaT: 'Ronda, tringa', needName: 'Write your name first',
  tableRules: 'Table rules', optLast: 'Dealer’s last card (l9a3a)', optFour: '4 cards on the first deal (four players)',
  nothing: 'Put a card down', canDarba: 'You can darba!', dealer: 'Dealer', lastDeal: 'Last deal',
  king: 'King!', ace: 'Ace!', none: 'Nothing taken!',
  intro: 'Take cards from the table and be first to 21 or 41 points.',
  credit: 'Cards: 12 drawings restored from a traditional Moroccan deck, the other 28 composed in the same style. Classic deck: Basquetteur, Wikimedia Commons, licensed CC BY-SA 3.0, background and format adapted.',
  sections: [
    { title: 'Taking cards', text: 'Play a card. It takes the card of the same rank, then every card that follows without a gap. After 7 comes 10. With no match, yours stays on the table.', ex: [['swords-05', 'clubs-05 clubs-06 swords-07 coins-10', 'The 5 takes 5, 6, 7 and 10']] },
    { title: 'Darba', text: 'Take the card the previous player just put down. They can answer with the same rank: they take everything back and your point is cancelled.', ex: [['clubs-07', 'swords-07', 'Darba', '+1'], ['coins-07', 'swords-07 clubs-07', 'Darba ×2, bkhamsa', '+5'], ['cups-07', 'swords-07 clubs-07 coins-07', 'Darba ×3, bachra', '+10']] },
    { title: 'Missa', text: 'Clear the table in one go. With a darba the points add up: 2, 6 or 11.', ex: [['coins-10', 'cups-10 clubs-11 swords-12', 'The table is empty', '+1']] },
    { title: 'Ronda and tringa', text: 'Called on the deal, counted when the hands are empty. The strongest takes the points of all. A tringa always beats a ronda.', ex: [['', 'cups-11 clubs-11', 'Ronda, a pair', '+1'], ['', 'coins-04 clubs-04 swords-04', 'Tringa, three alike', '+5']] },
    { title: 'The last card', text: 'The dealer’s very last card must take something. With a 12 the dealer’s side gets 5 points. With a 1, or if it takes nothing, the other side gets 5. It never scores a missa.', ex: [['swords-12', 'coins-12', 'King, for the dealer', '+5'], ['cups-01', 'clubs-01', 'Ace, for the other side', '+5']] },
    { title: 'End of the round', text: 'Whoever took last picks up what is left. Every card above 20 is worth 1 point. A win made with a darba waits one turn: the next player may still answer.', ex: [] },
  ],
};

const ar: Dict = {
  play: 'لعب', resume: 'كمّل اللعبة', newGame: 'لعبة جديدة', rules: 'القوانين', close: 'سد',
  players: 'اللاعبين', duel: 'واحد ضد واحد', teams: 'جوج ضد جوج', level: 'المستوى',
  easy: 'ساهل', normal: 'متوسط', hard: 'صعيب', target: 'اللعبة على', points: 'نقطة',
  you: 'نتا', us: 'حنا', them: 'هوما', yourTurn: 'النوبة ديالك', tapAgain: 'ورك مرة أخرى', swipe: 'جر كارطة للطابلة',
  turnOf: (n) => `${n} كيلعب`, dealing: 'تفريق الكارطة', cards: 'كارطة', left: 'كارطة باقية',
  soundOn: 'طفي الصوت', soundOff: 'شعل الصوت', home: 'الرئيسية', language: 'اللغة',
  roundDone: (n) => `سالات الجولة ${n}`, taken: 'الكارطة لي خديتو', bonus: 'فوق 20', total: 'المجموع',
  nextRound: 'الجولة الجاية', won: 'ربحتي', lost: 'خسرتي', again: 'عاود لعب',
  record: (w, l) => `ربحتي ${w}، خسرتي ${l}`,
  ronda: 'روندا', tringa: 'ترينگا', missa: 'ميسا', c1: 'ضربة', c5: 'بخمسة', c10: 'بعشرة',
  on: {
    withFriends: 'مع صحابك', friends: 'لعب مع صحابك', invited: 'راك معروض', name: 'سميتك', create: 'حل طابلة', opening: 'كتحل…', or: 'ولا', code: 'كود الطابلة', join: 'دخل',
    openFailed: 'الطابلة ما بغاتش تحل. شوف الكونيكسيون وعاود.', connecting: 'كنتكونيكطاو للطابلة…', reconnecting: 'تقطعات الكونيكسيون، كنرجعوك…',
    inviteText: 'أجي نلعبو الروندا:', computer: 'الروبو', host: 'مول الطابلة', here: 'واجد', away: 'مقطوع', sit: 'گلس هنا', table: 'الطابلة ديالك',
    copied: 'تكوبيا الليان', face: 'التصويرة', share: 'صيفط', start: 'بدا اللعب', waitHost: 'مول الطابلة غادي يبدا اللعب', fill: 'الروبو كيلعب فالبلايص الخاوية', leave: 'خرج من الطابلة',
    leaveAsk: 'تخرج من الطابلة؟ الروبو غادي يلعب فبلاصتك.', stay: 'بقى', waitOthers: 'كنتسناو الآخرين…', say: 'گول شي حاجة',
    missing: 'هاد الطابلة ما بقاتش. طلب ليان جديد.', full: 'هاد الطابلة عامرة.', replaced: 'اللعبة كاملة فأونگلي آخر.',
    phrases: { salam: 'سلام!', mezyan: 'مزيان!', hhh: 'ههههه', zreb: 'زرب شوية', darba: 'هاك الضربة!', gg: 'برافو!' },
  },
  deck: 'الكارطة', maroc: 'مغربية', classic: 'كلاسيك', loading: 'كنوجدو الكارطة',
  settings: 'الإعدادات', done: 'صافي', hints: 'بيّن الكارطة لي كتاخد', oneTap: 'لعب بوركة وحدة', comfort: 'الراحة', freeSeat: 'بلاصة خاوية', orComputer: 'ولا يلعب الروبو', last: 'القاعة', rondaT: 'روندا، ترينگا', needName: 'كتب سميتك اللول',
  tableRules: 'قوانين الطابلة', optLast: 'القاعة: آخر كارطة د المفرّق', optFour: '4 د الكارطات فالتفريقة اللولة (ربعة د اللاعبين)',
  nothing: 'حط كارطة', canDarba: 'تقدر تضرب!', dealer: 'المفرّق', lastDeal: 'اللخرة',
  king: 'بالري!', ace: 'باللاص!', none: 'ما خدا والو!',
  intro: 'خود الكارطة من الطابلة ووصل هو الأول لـ 21 ولا 41 نقطة.',
  credit: 'الكارطة: 12 رسم مرمم من كارطة مغربية تقليدية، و 28 الباقين تصاوبو بنفس الستيل. الكارطة الكلاسيك: Basquetteur، Wikimedia Commons، رخصة CC BY-SA 3.0، مع تعديل الخلفية والقياس.',
  sections: [
    { title: 'كيفاش تاخد', text: 'لعب كارطة. كتاخد لي بحالها فالرقم، وكاع لي تابعينها بالترتيب. من بعد 7 كاتجي 10. إلا ما كانت حتى وحدة بحالها، الكارطة ديالك كتبقى فالطابلة.', ex: [['swords-05', 'clubs-05 clubs-06 swords-07 coins-10', 'الـ 5 كتاخد 5 و 6 و 7 و 10']] },
    { title: 'الضربة', text: 'خود الكارطة لي يالاه حطها اللاعب لي قبل منك. يقدر يجاوبك بنفس الرقم: كياخد كلشي وكتلغى النقطة ديالك.', ex: [['clubs-07', 'swords-07', 'بواحد', '+1'], ['coins-07', 'swords-07 clubs-07', 'بخمسة', '+5'], ['cups-07', 'swords-07 clubs-07 coins-07', 'بعشرة', '+10']] },
    { title: 'ميسا', text: 'خوي الطابلة فضربة وحدة. مع الضربة كيتجمعو النقط: 2 ولا 6 ولا 11.', ex: [['coins-10', 'cups-10 clubs-11 swords-12', 'الطابلة خاوية', '+1']] },
    { title: 'روندا وترينگا', text: 'كيتعلنو فالتفريق وكيتحسبو ملي يساليو اليدين. الأقوى كياخد نقط كلشي. الترينگا ديما كتغلب الروندا.', ex: [['', 'cups-11 clubs-11', 'روندا، جوج بحال بحال', '+1'], ['', 'coins-04 clubs-04 swords-04', 'ترينگا، تلاتة بحال بحال', '+5']] },
    { title: 'القاعة', text: 'آخر كارطة د المفرّق خاصها تاخد. بـ 12 فريقو كيربح 5. بـ 1، ولا إلا ما خدا والو، الفريق الآخر كيربح 5. وعمرها ما كتعطي ميسا.', ex: [['swords-12', 'coins-12', 'بالري، للمفرّق', '+5'], ['cups-01', 'clubs-01', 'باللاص، للخصم', '+5']] },
    { title: 'آخر الجولة', text: 'لي خدا هو اللخر كيجمع لي بقا. كل كارطة فوق 20 بنقطة. إلا وصلتي للربحة بضربة كتسنى نوبة: اللاعب لي من بعد يقدر يجاوب.', ex: [] },
  ],
};

export const DICTS: Record<Lang, Dict> = { fr, en, ar };
export const LANGS: [Lang, string][] = [['fr', 'Français'], ['en', 'English'], ['ar', 'الدارجة']];
export const BOTS: Record<Lang, string[]> = {
  fr: ['', 'Samir', 'Khadija', 'Youssef'], en: ['', 'Samir', 'Khadija', 'Youssef'], ar: ['', 'سمير', 'خديجة', 'يوسف'],
};
