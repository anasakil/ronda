// After `vite build`: one page per language, with its own title, description, links between languages,
// social cards, structured data and a readable text for search engines. Also robots.txt and sitemap.xml.
// The text sits inside #root, so the game replaces it as soon as it starts.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';

const SITE = (process.env.SITE_URL || 'https://ronda.anasakil.dev').replace(/\/$/, '');
const DIST = new URL('../dist/', import.meta.url);
const today = new Date().toISOString().slice(0, 10);

/** dir: folder of the page ('' is the root). hreflang: what search engines read. */
const PAGES = {
  fr: {
    dir: '', hreflang: 'fr', html: 'fr', locale: 'fr_FR', rtl: false, name: 'Français',
    title: 'Ronda en ligne : jeux de cartes marocains gratuits',
    description: 'Jouez gratuitement à la Ronda, au Hez 2, à Kanza 15, à Dernière Carte, au Kant Copy, à la Dama et au Parchís, contre l’ordinateur ou en ligne avec vos amis. Jeu espagnol traditionnel, en darija, français et anglais.',
    keywords: 'ronda, ronda en ligne, jeu de ronda, ronda marocaine, hez 2, hez jouj, kant copy, dama, dames marocaines, jeu de cartes marocain, jeu de cartes espagnol, ronda gratuit, jouer ronda avec des amis, parchis, parchís en ligne, jeu de parchis',
    h1: 'Ronda, Hez 2, Kanza 15, Dernière Carte, Kant Copy, Dama et Parchís : les jeux marocains en ligne',
    intro: 'Les jeux des cafés marocains dans votre navigateur, gratuits et sans téléchargement. Jouez seul contre l’ordinateur, à trois niveaux, ou invitez vos amis avec un simple code. Le jeu de cartes espagnol traditionnel, des règles fidèles et une table aux couleurs du Maroc.',
    play: 'Jouer maintenant',
    games: [
      ['Ronda', 'Le grand classique : à 2 ou à 2 contre 2, prenez les cartes de la table avec la darba, la missa, la ronda et la tringa. Le premier à 21 ou 41 points gagne.'],
      ['Hez 2 (hez jouj)', 'De 2 à 4 joueurs, chacun pour soi : posez la même couleur ou le même numéro, le 2 fait piocher, le 1 fait passer le tour et le 7 change la couleur. Videz votre main le premier, ou jouez jusqu’au dernier.'],
      ['Kanza 15', 'De 2 à 4 joueurs ou 2 contre 2 : une carte de votre main et une ou deux de la table doivent faire exactement 15. L’or vaut 70 des 100 points du paquet.'],
      ['Dernière Carte', 'De 2 à 4 joueurs, 108 cartes en quatre couleurs : même couleur, même numéro ou même signe, des +2, des +4 et des changements de sens. Dites « Dernière carte ! » à l’avant-dernière carte, sinon on vous attrape.'],
      ['Kant Copy', 'Deux équipes de deux, tout le monde joue en même temps. Réunissez 4 cartes du même numéro et prévenez votre partenaire avec un signe secret, avant que les adversaires ne crient « Copy ! ».'],
      ['Parchís', 'De 2 à 4 joueurs, chacun ses 4 pions et un dé : un 5 pour sortir, un 6 pour rejouer, 20 cases quand on mange un pion et des murs qui bloquent le passage. Le premier à rentrer ses 4 pions au centre gagne.'],
      ['Dama (dames marocaines)', 'Les dames des cafés : 8 cases sur 8, 12 capsules chacun, dames volantes et nfakh en option. Prenez tous les pions de l’autre ou bloquez-le.'],
    ],
    featuresTitle: 'Ce que vous trouverez',
    features: ['Ordinateur facile, moyen ou difficile', 'Parties en ligne avec des amis grâce à un code', 'Tournois en élimination ou en championnat', 'Darija, français et anglais', 'Installable sur le téléphone comme une application', 'Gratuit, sans publicité et sans inscription'],
    faqTitle: 'Questions fréquentes',
    faq: [
      ['La Ronda est-elle gratuite ?', 'Oui. Tous les jeux sont gratuits, sans inscription et sans téléchargement. Ils marchent sur téléphone, tablette et ordinateur.'],
      ['Comment jouer à la Ronda avec des amis ?', 'Choisissez un jeu, touchez « Jouer avec des amis » et envoyez le lien ou le code. Vos amis rejoignent la même table où qu’ils soient.'],
      ['Peut-on jouer seul ?', 'Oui, contre l’ordinateur, en niveau facile, moyen ou difficile.'],
      ['Quels jeux marocains sont disponibles ?', 'La Ronda, le Hez 2 (hez jouj), Kanza 15, Dernière Carte, le Kant Copy, la Dama et le Parchís, avec le jeu de cartes espagnol traditionnel.'],
    ],
  },
  en: {
    dir: 'en', hreflang: 'en', html: 'en', locale: 'en_US', rtl: false, name: 'English',
    title: 'Ronda Online: Free Moroccan Card Games',
    description: 'Play Ronda, Hez 2, Kanza 15, Last Card, Kant Copy, Dama and Parchís for free, against the computer or online with friends. Traditional Spanish deck, in Darija, French and English. No download.',
    keywords: 'ronda, ronda card game, ronda online, moroccan card game, hez 2, hez jouj, kant copy, moroccan checkers, dama, spanish deck card game, play ronda with friends, free card games, parchis, parchís online, parcheesi',
    h1: 'Ronda, Hez 2, Kanza 15, Last Card, Kant Copy, Dama and Parchís: Moroccan games online',
    intro: 'The games of Moroccan cafés in your browser, free and with nothing to download. Play alone against a computer with three levels, or invite friends with a simple code. The traditional Spanish deck, faithful rules and a table in Moroccan colours.',
    play: 'Play now',
    games: [
      ['Ronda', 'The great classic: 1 against 1 or 2 against 2, take cards from the table with darba, missa, ronda and tringa. First to 21 or 41 points wins.'],
      ['Hez 2 (hez jouj)', '2 to 4 players, each for themselves: match the suit or the number, a 2 makes the next player draw, a 1 skips a turn and a 7 changes the suit. Empty your hand first, or play on to find the last one.'],
      ['Kanza 15', '2 to 4 players or 2 against 2: one card from your hand and one or two from the table must make exactly 15. Gold is worth 70 of the 100 points in the pack.'],
      ['Last Card', '2 to 4 players and 108 cards in four colours: match the colour, the number or the sign, with +2, +4 and changes of direction. Say “Last card!” on your second to last card, or get caught.'],
      ['Kant Copy', 'Two teams of two, and everyone plays at once. Collect 4 cards of the same number and tell your partner with a secret sign, before the other team shouts “Copy!”.'],
      ['Parchís', '2 to 4 players, 4 pieces each and one die: a 5 to come out, a 6 to roll again, 20 squares for taking a piece and walls that block the way. The first to bring all 4 pieces to the centre wins.'],
      ['Dama (Moroccan checkers)', 'Café checkers: 8 by 8 squares, 12 bottle caps each, flying dames and nfakh as an option. Take all of your opponent’s men or leave them no move.'],
    ],
    featuresTitle: 'What you get',
    features: ['Computer opponent: easy, medium or hard', 'Online games with friends using a code', 'Knockout and league tournaments', 'Darija, French and English', 'Installs on your phone like an app', 'Free, no ads, no sign-up'],
    faqTitle: 'Frequently asked questions',
    faq: [
      ['Is Ronda free to play?', 'Yes. All the games are free, with no sign-up and no download. They work on phones, tablets and computers.'],
      ['How do I play Ronda with friends?', 'Pick a game, tap “Play with friends” and send the link or the code. Your friends join the same table from anywhere.'],
      ['Can I play alone?', 'Yes, against the computer on easy, medium or hard.'],
      ['Which Moroccan games are there?', 'Ronda, Hez 2 (hez jouj), Kanza 15, Last Card, Kant Copy, Dama and Parchís, with the traditional Spanish deck.'],
    ],
  },
  ar: {
    dir: 'ar', hreflang: 'ar-MA', html: 'ar-MA', locale: 'ar_MA', rtl: true, name: 'الدارجة',
    title: 'روندا أونلاين: لعب الكارطة المغربية فابور',
    description: 'لعب روندا، هز جوج، كانزة 15، وحدة، كانت كوبي، الضامة والبارتشي فابور، ضد الروبو ولا مع صحابك أونلاين. الكارطة الإسبانية التقليدية، بالدارجة والفرنسية والإنجليزية، بلا تحميل.',
    keywords: 'روندا, لعب روندا, روندا أونلاين, هز جوج, كانت كوبي, الضامة, ضامة مغربية, الكارطة المغربية, لعب الكارطة, ronda, hez 2, kant copy, dama',
    h1: 'روندا، هز جوج، كانزة 15، وحدة، كانت كوبي، الضامة والبارتشي: اللعب المغربي أونلاين',
    intro: 'اللعب د القهاوي المغربية فالمتصفح ديالك، فابور وبلا ما تحمّل والو. لعب بوحدك ضد الروبو ب 3 د المستويات، ولا عيط لصحابك بكود ساهل. الكارطة الإسبانية التقليدية، قوانين صحيحة وطابلة بألوان المغرب.',
    play: 'لعب دابا',
    games: [
      ['روندا', 'اللعبة المشهورة: واحد ضد واحد ولا جوج ضد جوج، خود الكارطة من الطابلة بالضربة والميسا والروندا والترينگا. لي وصل اللول ل 21 ولا 41 نقطة ربح.'],
      ['هز جوج', 'من 2 حتى ل 4 د اللاعبين، كل واحد على راسو: حط نفس النوع ولا نفس الرقم، الجوج كيهزّ، الواحد كيدوّز النوبة والسبعة كتبدل النوع. خوي يديك هو اللول، ولا كمّل حتى للخر.'],
      ['كانزة 15', 'من 2 حتى ل 4 د اللاعبين ولا جوج ضد جوج: كارطة من يديك ووحدة ولا جوج من الطابلة خاصهم يجيبو 15 نيشان. الذهب فيه 70 من 100 نقطة.'],
      ['وحدة', 'من 2 حتى ل 4 د اللاعبين، 108 كارطة ب 4 د الألوان: نفس اللون، نفس الرقم ولا نفس العلامة، مع +2 و +4 وقلب الدور. ملي يبقاو ليك 2 كارطات گول «وحدة!» ولا غادي تشد.'],
      ['كانت كوبي', 'جوج فرق د جوج، وكلشي كيلعب فنفس الوقت. جمع 4 كارطات من نفس الرقم وعلم صاحبك بإشارة سرية، قبل ما يگولو الخصوم «كوبي!».'],
      ['البارتشي', 'من 2 حتى ل 4 د اللاعبين، كل واحد عندو 4 د البيادق ونرد واحد: الخمسة باش تخرج، الستة باش تعاود، 20 خانة ملي تاكل بيدق، والحيوط كيسدّو الطريق. اللول لي دخّل 4 د البيادق للوسط ربح.'],
      ['الضامة', 'الضامة د القهاوي: 8 خانات على 8، و 12 د الكابسولات لكل واحد، ضامة طايرة والنفخ اختياري. كول كاع البيادق ديال الخصم ولا حصرو.'],
    ],
    featuresTitle: 'شنو كاين',
    features: ['الروبو: ساهل، متوسط ولا صعيب', 'لعب أونلاين مع صحابك بالكود', 'تورنوا بالإقصاء ولا بالبطولة', 'بالدارجة والفرنسية والإنجليزية', 'كتّركب فالتيليفون بحال شي تطبيق', 'فابور، بلا إشهار وبلا تسجيل'],
    faqTitle: 'أسئلة كيتعاودو',
    faq: [
      ['واش روندا فابور؟', 'إيه. كاع اللعب فابور، بلا تسجيل وبلا تحميل. كيخدمو فالتيليفون والتابليت والبيسي.'],
      ['كيفاش نلعب روندا مع صحابي؟', 'ختار اللعبة، ورك على «عيط لصحابك» وصيفط الرابط ولا الكود. صحابك كيدخلو لنفس الطابلة فين ما كانو.'],
      ['واش نقدر نلعب بوحدي؟', 'إيه، ضد الروبو فالمستوى الساهل، المتوسط ولا الصعيب.'],
      ['شنو هوما اللعب لي كاينين؟', 'روندا، هز جوج، كانزة 15، وحدة، كانت كوبي، الضامة والبارتشي، بالكارطة الإسبانية التقليدية.'],
    ],
  },
};

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const urlOf = (p) => `${SITE}/${p.dir ? `${p.dir}/` : ''}`;
const langs = Object.values(PAGES);

function head(p) {
  const url = urlOf(p), image = `${SITE}/og.jpg`;
  const alternates = [...langs.map((x) => `<link rel="alternate" hreflang="${x.hreflang}" href="${urlOf(x)}" />`), `<link rel="alternate" hreflang="x-default" href="${urlOf(PAGES.fr)}" />`];
  const data = {
    '@context': 'https://schema.org',
    '@graph': [
      { '@type': 'WebSite', '@id': `${SITE}/#site`, name: 'Ronda', url: `${SITE}/`, inLanguage: langs.map((x) => x.hreflang) },
      {
        '@type': ['VideoGame', 'WebApplication'], '@id': `${url}#game`, name: 'Ronda', alternateName: ['روندا', 'Hez 2', 'هز جوج', 'Kanza 15', 'كانزة 15', 'Kanza', 'Dernière Carte', 'Last Card', 'Wa7da', 'وحدة', 'Kant Copy', 'كانت كوبي', 'Dama', 'الضامة', 'Parchís', 'البارتشي'],
        url, description: p.description, inLanguage: p.hreflang, image, applicationCategory: 'GameApplication', operatingSystem: 'Any', browserRequirements: 'Requires JavaScript',
        gamePlatform: 'Web browser', genre: ['Card game', 'Board game'], playMode: ['SinglePlayer', 'MultiPlayer'], numberOfPlayers: { '@type': 'QuantitativeValue', minValue: 1, maxValue: 4 },
        offers: { '@type': 'Offer', price: 0, priceCurrency: 'MAD', availability: 'https://schema.org/InStock' },
        author: { '@type': 'Person', name: 'Anas Akil' }, isPartOf: { '@id': `${SITE}/#site` },
      },
      { '@type': 'FAQPage', '@id': `${url}#faq`, inLanguage: p.hreflang, mainEntity: p.faq.map(([q, a]) => ({ '@type': 'Question', name: q, acceptedAnswer: { '@type': 'Answer', text: a } })) },
    ],
  };
  return [
    `<title>${esc(p.title)}</title>`,
    `<meta name="description" content="${esc(p.description)}" />`,
    `<meta name="keywords" content="${esc(p.keywords)}" />`,
    `<meta name="robots" content="index, follow, max-image-preview:large" />`,
    `<meta name="author" content="Anas Akil" />`,
    `<link rel="canonical" href="${url}" />`,
    ...alternates,
    `<meta property="og:type" content="website" />`,
    `<meta property="og:site_name" content="Ronda" />`,
    `<meta property="og:title" content="${esc(p.title)}" />`,
    `<meta property="og:description" content="${esc(p.description)}" />`,
    `<meta property="og:url" content="${url}" />`,
    `<meta property="og:image" content="${image}" />`,
    `<meta property="og:image:width" content="1200" />`,
    `<meta property="og:image:height" content="630" />`,
    `<meta property="og:image:alt" content="${esc(p.h1)}" />`,
    `<meta property="og:locale" content="${p.locale}" />`,
    ...langs.filter((x) => x !== p).map((x) => `<meta property="og:locale:alternate" content="${x.locale}" />`),
    `<meta name="twitter:card" content="summary_large_image" />`,
    `<meta name="twitter:title" content="${esc(p.title)}" />`,
    `<meta name="twitter:description" content="${esc(p.description)}" />`,
    `<meta name="twitter:image" content="${image}" />`,
    `<script type="application/ld+json">${JSON.stringify(data).replace(/</g, '\\u003c')}</script>`,
  ].join('\n    ');
}

function body(p) {
  const other = langs.filter((x) => x !== p).map((x) => `<a href="${urlOf(x)}" hreflang="${x.hreflang}" lang="${x.html}">${esc(x.name)}</a>`).join(' · ');
  return `
      <article class="seo" dir="${p.rtl ? 'rtl' : 'ltr'}">
        <style>.seo{max-width:760px;margin:0 auto;padding:40px 22px;color:#fbf3e2;font:16px/1.6 system-ui,sans-serif}.seo h1{font-size:30px;line-height:1.2}.seo h2{font-size:20px;margin-top:28px}.seo a{color:#ffc23d}.seo .go{display:inline-block;margin:8px 0 4px;padding:10px 20px;border-radius:12px;background:#fbf3e2;color:#1c100d;font-weight:600;text-decoration:none}.seo dt{font-weight:600;margin-top:12px}.seo dd{margin:2px 0 0}</style>
        <nav>${other}</nav>
        <h1>${esc(p.h1)}</h1>
        <p>${esc(p.intro)}</p>
        ${p.games.map(([n, d]) => `<section><h2>${esc(n)}</h2><p>${esc(d)}</p></section>`).join('\n        ')}
        <h2>${esc(p.featuresTitle)}</h2>
        <ul>${p.features.map((f) => `<li>${esc(f)}</li>`).join('')}</ul>
        <h2>${esc(p.faqTitle)}</h2>
        <dl>${p.faq.map(([q, a]) => `<dt>${esc(q)}</dt><dd>${esc(a)}</dd>`).join('')}</dl>
      </article>
    `;
}

const built = readFileSync(new URL('index.html', DIST), 'utf8');
if (!built.includes('<!-- seo:head -->') || !built.includes('<!-- seo:body -->')) throw new Error('index.html has lost its seo markers');

for (const p of langs) {
  let html = built
    .replace(/<html lang="[^"]*">/, `<html lang="${p.html}" dir="${p.rtl ? 'rtl' : 'ltr'}">`)
    .replace(/<!-- seo:head -->[\s\S]*?<!-- \/seo:head -->/, head(p))
    .replace('<!-- seo:body -->', body(p));
  // A page in a folder reaches the files of the game one level up.
  if (p.dir) html = html.replace(/(href|src)="\.\//g, '$1="../');
  const folder = p.dir ? new URL(`${p.dir}/`, DIST) : DIST;
  mkdirSync(folder, { recursive: true });
  writeFileSync(new URL('index.html', folder), html);
}

writeFileSync(new URL('robots.txt', DIST), `User-agent: *\nAllow: /\nDisallow: /api/\n\nSitemap: ${SITE}/sitemap.xml\n`);
const links = langs.map((x) => `    <xhtml:link rel="alternate" hreflang="${x.hreflang}" href="${urlOf(x)}" />`).concat(`    <xhtml:link rel="alternate" hreflang="x-default" href="${urlOf(PAGES.fr)}" />`).join('\n');
writeFileSync(new URL('sitemap.xml', DIST), `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">
${langs.map((p) => `  <url>\n    <loc>${urlOf(p)}</loc>\n    <lastmod>${today}</lastmod>\n    <changefreq>weekly</changefreq>\n    <priority>${p.dir ? '0.9' : '1.0'}</priority>\n${links}\n  </url>`).join('\n')}
</urlset>
`);
console.log(`seo: ${langs.length} language pages, robots.txt and sitemap.xml for ${SITE}`);
