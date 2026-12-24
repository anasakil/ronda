export type Lang = 'fr' | 'en' | 'ar';

const fr = {
  play: 'Jouer', resume: 'Reprendre la partie', newGame: 'Nouvelle partie', rules: 'Règles', close: 'Fermer',
  players: 'Joueurs', duel: '1 contre 1', teams: '2 contre 2', level: 'Niveau',
  easy: 'Facile', normal: 'Moyen', hard: 'Difficile', target: 'Partie en', points: 'points',
  you: 'Vous', us: 'Nous', them: 'Eux', yourTurn: 'À vous de jouer', tapAgain: 'Touchez encore pour jouer',
  turnOf: (n: string) => `${n} joue`, dealing: 'Distribution', cards: 'cartes', left: 'cartes à distribuer',
  soundOn: 'Couper le son', soundOff: 'Activer le son', home: 'Accueil', language: 'Langue',
  roundDone: (n: number) => `Fin de la manche ${n}`, taken: 'Cartes prises', bonus: 'Au-delà de 20', total: 'Total',
  nextRound: 'Manche suivante', won: 'Partie gagnée', lost: 'Partie perdue', again: 'Rejouer',
  record: (w: number, l: number) => `Bilan : ${w} gagnées, ${l} perdues`,
  ronda: 'Ronda', tringa: 'Tringa', missa: 'Missa', c1: 'B’wahed', c5: 'B’khamsa', c10: 'B’achra',
  r: {
    goal: 'But du jeu', goalT: 'Atteindre le premier 21 ou 41 points, avec les annonces, les coups spéciaux et le nombre de cartes prises.',
    turn: 'À votre tour', turnT: 'Posez une carte. Si une carte de même valeur est sur la table, vous la prenez, avec toutes celles qui la suivent sans trou. Après le 7 vient le 10. Sinon, votre carte reste sur la table.',
    ex: 'Le 6 prend 6, 7 et 10. Le 12 reste, car il manque le 11.',
    pts: 'Les points',
    list: [
      ['Ronda', 'Deux cartes de même valeur en main', '1'], ['Tringa', 'Trois cartes de même valeur en main', '5'],
      ['Missa', 'Vous videz la table', '1'], ['B’wahed', 'Vous prenez la carte qui vient d’être jouée', '1'],
      ['B’khamsa', 'Troisième carte identique de suite (à quatre)', '5'], ['B’achra', 'Quatrième carte identique de suite (à quatre)', '10'],
    ],
    calls: 'Ronda et tringa sont annoncées automatiquement. Si plusieurs joueurs en ont, la plus forte gagne tous les points.',
    end: 'Fin de la manche', endT: 'Le dernier à avoir pris ramasse le reste de la table. Chaque carte au-delà de 20 vaut 1 point. La toute dernière carte ne donne pas de missa.',
    credit: 'Dessins des cartes : Basquetteur, Wikimedia Commons, licence CC BY-SA 3.0, fond et format adaptés.',
  },
};
export type Dict = typeof fr;

const en: Dict = {
  play: 'Play', resume: 'Resume game', newGame: 'New game', rules: 'Rules', close: 'Close',
  players: 'Players', duel: '1 against 1', teams: '2 against 2', level: 'Level',
  easy: 'Easy', normal: 'Medium', hard: 'Hard', target: 'Play to', points: 'points',
  you: 'You', us: 'Us', them: 'Them', yourTurn: 'Your turn', tapAgain: 'Tap again to play',
  turnOf: (n) => `${n} is playing`, dealing: 'Dealing', cards: 'cards', left: 'cards left to deal',
  soundOn: 'Turn sound off', soundOff: 'Turn sound on', home: 'Home', language: 'Language',
  roundDone: (n) => `Round ${n} finished`, taken: 'Cards taken', bonus: 'Above 20', total: 'Total',
  nextRound: 'Next round', won: 'You won', lost: 'You lost', again: 'Play again',
  record: (w, l) => `Record: ${w} won, ${l} lost`,
  ronda: 'Ronda', tringa: 'Tringa', missa: 'Missa', c1: 'B’wahed', c5: 'B’khamsa', c10: 'B’achra',
  r: {
    goal: 'Goal', goalT: 'Be first to 21 or 41 points, from calls, special captures and the number of cards you take.',
    turn: 'Your turn', turnT: 'Play one card. If the table has a card of the same rank, you take it, plus every card that follows it without a gap. After 7 comes 10. If nothing matches, your card stays on the table.',
    ex: 'The 6 takes 6, 7 and 10. The 12 stays, because the 11 is missing.',
    pts: 'Points',
    list: [
      ['Ronda', 'Two cards of the same rank in your hand', '1'], ['Tringa', 'Three cards of the same rank in your hand', '5'],
      ['Missa', 'You clear the table', '1'], ['B’wahed', 'You take the card that was just played', '1'],
      ['B’khamsa', 'Third card of the same rank in a row (four players)', '5'], ['B’achra', 'Fourth card of the same rank in a row (four players)', '10'],
    ],
    calls: 'Ronda and tringa are called for you. If several players have one, the strongest wins all the points.',
    end: 'End of the round', endT: 'Whoever captured last picks up what is left on the table. Every card above 20 is worth 1 point. The very last card gives no missa.',
    credit: 'Card artwork: Basquetteur, Wikimedia Commons, licensed CC BY-SA 3.0, background and format adapted.',
  },
};

const ar: Dict = {
  play: 'لعب', resume: 'كمّل اللعبة', newGame: 'لعبة جديدة', rules: 'القوانين', close: 'سد',
  players: 'اللاعبين', duel: 'واحد ضد واحد', teams: 'جوج ضد جوج', level: 'المستوى',
  easy: 'ساهل', normal: 'متوسط', hard: 'صعيب', target: 'اللعبة على', points: 'نقطة',
  you: 'نتا', us: 'حنا', them: 'هوما', yourTurn: 'النوبة ديالك', tapAgain: 'ورك مرة أخرى باش تلعب',
  turnOf: (n) => `${n} كيلعب`, dealing: 'تفريق الكارطة', cards: 'كارطة', left: 'كارطة باقية',
  soundOn: 'طفي الصوت', soundOff: 'شعل الصوت', home: 'الرئيسية', language: 'اللغة',
  roundDone: (n) => `سالات الجولة ${n}`, taken: 'الكارطة لي خديتو', bonus: 'فوق 20', total: 'المجموع',
  nextRound: 'الجولة الجاية', won: 'ربحتي', lost: 'خسرتي', again: 'عاود لعب',
  record: (w, l) => `ربحتي ${w}، خسرتي ${l}`,
  ronda: 'روندا', tringa: 'ترينگا', missa: 'ميسا', c1: 'بواحد', c5: 'بخمسة', c10: 'بعشرة',
  r: {
    goal: 'الهدف', goalT: 'توصل هو الأول لـ 21 ولا 41 نقطة، بالإعلانات والضربات وعدد الكارطة لي خديتي.',
    turn: 'فالنوبة ديالك', turnT: 'لعب كارطة وحدة. إلا كانت فالطابلة كارطة بنفس الرقم، كتاخدها هي وكاع لي تابعينها بالترتيب. من بعد 7 كاتجي 10. إلا ما كان والو، الكارطة ديالك كتبقى فالطابلة.',
    ex: 'الـ 6 كتاخد 6 و 7 و 10. الـ 12 كتبقى حيت ناقصة الـ 11.',
    pts: 'النقط',
    list: [
      ['روندا', 'جوج كارطات بنفس الرقم فيديك', '1'], ['ترينگا', 'تلاتة د الكارطات بنفس الرقم فيديك', '5'],
      ['ميسا', 'خويتي الطابلة', '1'], ['بواحد', 'خديتي الكارطة لي يالاه تلعبات', '1'],
      ['بخمسة', 'تالت كارطة بنفس الرقم متابعة (ربعة د اللاعبين)', '5'], ['بعشرة', 'رابع كارطة بنفس الرقم متابعة (ربعة د اللاعبين)', '10'],
    ],
    calls: 'الروندا والترينگا كيتعلنو بوحدهم. إلا كانو عند بزاف، الأقوى كياخد كاع النقط.',
    end: 'آخر الجولة', endT: 'لي خدا هو اللخر كيجمع لي بقا فالطابلة. كل كارطة فوق 20 بنقطة. آخر كارطة ما فيهاش ميسا.',
    credit: 'رسوم الكارطة: Basquetteur، Wikimedia Commons، رخصة CC BY-SA 3.0، مع تعديل الخلفية والقياس.',
  },
};

export const DICTS: Record<Lang, Dict> = { fr, en, ar };
export const LANGS: [Lang, string][] = [['fr', 'Français'], ['en', 'English'], ['ar', 'الدارجة']];
export const BOTS: Record<Lang, string[]> = {
  fr: ['', 'Samir', 'Khadija', 'Youssef'], en: ['', 'Samir', 'Khadija', 'Youssef'], ar: ['', 'سمير', 'خديجة', 'يوسف'],
};
