import {mix} from './mix.ts'
import {horror} from './horror.ts'
import {action} from './action.ts'
import {disney} from './disney.ts'
export const genres = ['Disney','Commedia','Azione','Avventura','Animazione','Dramma','Romantico','Fantascienza','Thriller','Horror','Fantasy','Giallo'] as const
export type Genre = typeof genres[number]
export type Movie = { image?:string; id:string; title:string; year:number; minutes:number; genres:Genre[]; director:string; plot:string }
function film(id:string,title:string,year:number,minutes:number,genres:Genre[],director:string,plot:string): Movie {
  return {id,title,year,minutes,genres,director,plot}
}

const original = [
  film("dune","Dune • Parte due",2024,166,["Fantascienza","Avventura"],"Denis Villeneuve","Su Arrakis, Paul si unisce a Chani e ai Fremen. Mentre prepara la vendetta contro chi ha distrutto la sua famiglia, intravede il prezzo terribile della vittoria."),
  film("lalaland","La La Land",2016,128,["Romantico","Dramma"],"Damien Chazelle","A Los Angeles un’aspirante attrice e un pianista jazz si innamorano. Per inseguire i loro sogni dovranno capire quanto spazio resta per loro due."),
  film("interstellar","Interstellar",2014,169,["Fantascienza","Avventura"],"Christopher Nolan","La Terra è sempre più inospitale. Un pilota lascia i figli e attraversa un varco nello spazio alla ricerca di una nuova casa per l’umanità."),
  film("grand","Grand Budapest Hotel",2014,100,["Commedia","Avventura"],"Wes Anderson","Un concierge impeccabile e il suo giovane assistente sono coinvolti nel furto di un quadro, tra eredità contese e rocambolesche fughe sulle Alpi."),
  film("batman","The Batman",2022,176,["Azione","Giallo","Thriller"],"Matt Reeves","Un assassino lascia indovinelli sulle scene dei delitti. Per risolverli Batman deve scavare nel passato di Gotham e della sua famiglia."),
  film("chihiro","La città incantata",2001,125,["Animazione","Fantasy","Avventura"],"Hayao Miyazaki","Chihiro si ritrova in uno stabilimento termale per spiriti. Per liberare i suoi genitori deve lavorare per una strega e ricordare il suo vero nome."),
  film("pulp","Pulp Fiction",1994,154,["Thriller","Commedia"],"Quentin Tarantino","Due sicari, un pugile in fuga e una coppia di rapinatori si incrociano a Los Angeles in una sequenza di imprevisti e scelte improbabili."),
  film("parasite","Parasite",2019,132,["Thriller","Dramma","Commedia"],"Bong Joon-ho","Un ragazzo si fa assumere come insegnante privato in una villa di Seul. Uno dopo l’altro, anche i suoi parenti riescono a entrare in casa."),
  film("spider","Spider-Man • Across the Spider-Verse",2023,140,["Animazione","Azione","Avventura"],"Joaquim Dos Santos, Kemp Powers e Justin K. Thompson","Miles ritrova Gwen e incontra una squadra di eroi provenienti da altri universi. La loro idea di come salvare il mondo lo mette davanti a una scelta impossibile."),
  film("oppenheimer","Oppenheimer",2023,180,["Dramma"],"Christopher Nolan","Il fisico alla guida del progetto Manhattan ripercorre la corsa alla bomba atomica e si confronta con le conseguenze della sua invenzione."),
  film("arrival","Arrival",2016,116,["Fantascienza","Dramma"],"Denis Villeneuve","Dodici astronavi appaiono sulla Terra. Una linguista cerca di decifrare i segni dei visitatori prima che la paura scateni una guerra."),
  film("knives","Cena con delitto • Knives Out",2019,130,["Giallo","Commedia"],"Rian Johnson","Dopo la festa di compleanno di un celebre scrittore, il detective Benoit Blanc indaga sulla sua morte tra gli alibi della famiglia e un testamento inatteso."),
  film("barbie","Barbie",2023,114,["Commedia","Fantasy"],"Greta Gerwig","A Barbieland le giornate sono tutte perfette, finché Barbie inizia a farsi strane domande e parte per il mondo reale con Ken al seguito."),
  film("everything","Everything Everywhere All at Once",2022,139,["Fantascienza","Azione","Commedia"],"Daniel Kwan e Daniel Scheinert","Tra conti della lavanderia e tensioni in famiglia, Evelyn scopre di poter attingere alle abilità di tutte le altre versioni di sé."),
  film("whiplash","Whiplash",2014,106,["Dramma"],"Damien Chazelle","Un giovane batterista entra nella band più ambita del conservatorio. Il direttore lo spinge fino al limite in nome della perfezione."),
  film("truman","The Truman Show",1998,103,["Commedia","Dramma","Fantascienza"],"Peter Weir","Una luce cade dal cielo e Truman inizia a notare piccole crepe nella tranquillità della sua città. Milioni di persone stanno a guardare."),
  film("soul","Soul",2020,100,["Disney","Animazione","Fantasy"],"Pete Docter e Kemp Powers","Proprio il giorno del concerto che aspettava da sempre, un insegnante di musica finisce in un luogo dove le anime si preparano alla vita."),
  film("amelie","Il favoloso mondo di Amélie",2001,122,["Romantico","Commedia"],"Jean-Pierre Jeunet","Una cameriera di Montmartre trova una scatola di ricordi e decide di cambiare di nascosto la vita delle persone che incontra."),
  film("inception","Inception",2010,148,["Fantascienza","Azione","Thriller"],"Christopher Nolan","Un ladro specializzato nell’entrare nei sogni riceve un incarico insolito. Questa volta dovrà piantare un’idea nella mente di un erede."),
  film("her","Lei",2013,126,["Romantico","Fantascienza","Dramma"],"Spike Jonze","In una Los Angeles del prossimo futuro, uno scrittore solitario stringe un legame sempre più intimo con la voce del suo nuovo sistema operativo."),
  film("fall","The Fall Guy",2024,126,["Azione","Commedia","Romantico"],"David Leitch","Uno stuntman torna sul set per aiutare la regista che ama. Quando il protagonista scompare, si ritrova in una vera indagine."),
  film("gladiator","Il gladiatore",2000,155,["Azione","Avventura","Dramma"],"Ridley Scott","Tradito dal nuovo imperatore, il generale Massimo diventa gladiatore e cerca la strada per tornare a Roma e ottenere giustizia."),
  film("back","Ritorno al futuro",1985,116,["Fantascienza","Commedia","Avventura"],"Robert Zemeckis","Catapultato nel 1955 a bordo di una DeLorean, Marty rischia di impedire il primo incontro tra i propri genitori."),
  film("life","La vita è bella",1997,116,["Dramma","Commedia"],"Roberto Benigni","Guido conquista Dora con la fantasia. Anni dopo, deportato con il figlio, prova a proteggerlo facendo passare la prigionia per un gioco a punti."),
  film("perfect","Perfetti sconosciuti",2016,97,["Commedia","Dramma"],"Paolo Genovese","A cena sette amici mettono i telefoni sul tavolo e promettono di condividere ogni chiamata e messaggio. Quanto possono reggere i loro segreti?"),
  film("paola","C’è ancora domani",2023,118,["Dramma","Commedia"],"Paola Cortellesi","Nella Roma del dopoguerra, Delia si divide tra tanti lavori e una vita familiare difficile. Una lettera le dà il coraggio di fare un piano."),
  film("intouchables","Quasi amici",2011,112,["Commedia","Dramma"],"Olivier Nakache ed Éric Toledano","Un ricco parigino rimasto tetraplegico assume come assistente un ragazzo di periferia. Tra musica e sfide nasce un’amicizia fuori dagli schemi."),
  film("coco","Coco",2017,105,["Disney","Animazione","Avventura","Fantasy"],"Lee Unkrich e Adrian Molina","Miguel vuole diventare musicista anche se in famiglia la musica è proibita. Durante la festa dei morti parte per un viaggio tra i suoi antenati."),
  film("shutter","Shutter Island",2010,138,["Thriller","Giallo"],"Martin Scorsese","Due agenti federali raggiungono un ospedale psichiatrico su un’isola per indagare sulla scomparsa di una paziente. Una tempesta li blocca lì."),
  film("luca","Luca",2021,95,["Disney","Animazione","Avventura"],"Enrico Casarosa","Due amici sognano una Vespa e un’estate di libertà in un borgo della Riviera ligure. Devono solo evitare che qualcuno li veda bagnati."),
  film("mad","Mad Max • Fury Road",2015,120,["Azione","Avventura","Fantascienza"],"George Miller","Max si allea con Furiosa in una fuga attraverso il deserto, inseguito da un esercito pronto a tutto per riprendersi le fuggitive."),
  film("before","Prima dell’alba",1995,101,["Romantico","Dramma"],"Richard Linklater","Jesse e Céline si conoscono in treno e decidono di scendere a Vienna. Hanno una notte intera per perdersi tra le vie della città."),
  film("getout","Scappa • Get Out",2017,104,["Horror","Thriller"],"Jordan Peele","Chris trascorre il weekend a casa dei genitori della fidanzata. Dietro l’accoglienza fin troppo cordiale si nasconde qualcosa di inquietante."),
  film("quiet","A Quiet Place • Un posto tranquillo",2018,90,["Horror","Thriller","Fantascienza"],"John Krasinski","In un mondo invaso da creature che cacciano seguendo i rumori, una famiglia ha imparato a vivere nel silenzio più assoluto."),
  film("shining","Shining",1980,146,["Horror","Thriller"],"Stanley Kubrick","Un aspirante scrittore accetta di custodire un albergo isolato durante l’inverno. Suo figlio comincia a vedere cose che nessun altro vede."),
  film("notting","Notting Hill",1999,124,["Romantico","Commedia"],"Roger Michell","Una stella di Hollywood entra nella piccola libreria londinese di William. Una spremuta rovesciata dà inizio a una storia sotto i riflettori."),
  film("ring","Il Signore degli Anelli • La Compagnia dell’Anello",2001,178,["Fantasy","Avventura"],"Peter Jackson","Frodo lascia la Contea per distruggere un anello che minaccia la Terra di Mezzo. Otto compagni si uniscono al suo viaggio."),
  film("hangover","Una notte da leoni",2009,100,["Commedia"],"Todd Phillips","Dopo un addio al celibato a Las Vegas, tre amici si svegliano senza ricordi e senza lo sposo. Restano poche ore per ritrovarlo."),
  film("prada","Il diavolo veste Prada",2006,109,["Commedia","Dramma"],"David Frankel","Andy entra nella redazione di una celebre rivista di moda. Destreggiarsi tra le richieste della direttrice le lascia sempre meno tempo per sé."),
  film("jaws","Lo squalo",1975,124,["Thriller","Avventura","Horror"],"Steven Spielberg","Un predatore minaccia una località balneare. Il capo della polizia, uno scienziato e un pescatore salpano per trovarlo."),
  film("dune1","Dune",2021,155,["Fantascienza","Avventura"],"Denis Villeneuve","La famiglia di Paul Atreides assume il controllo di Arrakis, pianeta desertico che custodisce la sostanza più preziosa dell’universo."),
  film("wild","Il robot selvaggio",2024,102,["Animazione","Avventura","Fantascienza"],"Chris Sanders","Naufragata su un’isola, una robot impara il linguaggio degli animali e si ritrova a crescere un piccolo d’oca rimasto solo."),
  film("forrest","Forrest Gump",1994,142,["Dramma","Romantico"],"Robert Zemeckis","Seduto a una fermata dell’autobus, Forrest racconta una vita che attraversa decenni di storia americana, sempre con Jenny nel cuore."),
  film("conclave","Conclave",2024,120,["Thriller","Dramma"],"Edward Berger","La morte del papa riunisce i cardinali in Vaticano. Mentre organizza l’elezione del successore, il decano scopre una serie di segreti."),
  film("topgun","Top Gun • Maverick",2022,130,["Azione","Avventura"],"Joseph Kosinski","Maverick torna alla scuola di volo per addestrare una squadra per una missione rischiosa. Tra i piloti c’è il figlio del suo vecchio amico."),
  film("blade","Blade Runner 2049",2017,164,["Fantascienza","Thriller"],"Denis Villeneuve","Durante una missione l’agente K trova una traccia che lo conduce verso un ex cacciatore di replicanti scomparso da trent’anni."),
  film("drive","Drive",2011,100,["Thriller","Azione"],"Nicolas Winding Refn","Di giorno stuntman e di notte autista per rapinatori, un uomo di poche parole rischia tutto per proteggere la vicina e suo figlio."),
  film("harry","Harry Potter e la pietra filosofale",2001,152,["Fantasy","Avventura"],"Chris Columbus","Una lettera porta Harry a Hogwarts, dove scopre la magia, stringe le prime amicizie e indaga sul mistero di un corridoio proibito."),
  film("corpse","La sposa cadavere",2005,77,["Animazione","Fantasy","Romantico"],"Tim Burton e Mike Johnson","Mentre prova i voti nuziali nel bosco, Victor sposa per errore una misteriosa ragazza che lo trascina nel vivace mondo dei morti."),
  film("palm","Palm Springs",2020,90,["Romantico","Commedia","Fantascienza"],"Max Barbakow","A un matrimonio nel deserto Sarah incontra Nyles. Il mattino dopo scopre che dovrà rivivere quella stessa giornata insieme a lui.")
]

const additions:readonly (readonly [string,string,number,number,readonly Genre[],string,string])[]=[...disney,...horror,...action,...mix]
export const movies:Movie[]=[...original,...additions.map(([id,title,year,min,tags,dir,plot])=>film(id,title,year,min,[...tags],dir,plot))]
export const byId = new Map(movies.map(movie => [movie.id, movie]))
export const movieById = (id: string) => byId.get(id)!
export const isRemote=(id:unknown):id is string=>typeof id==='string'&&/^tmdb-\d{1,10}$/.test(id)
export function remember(items:Movie[]){
  for(const m of items)if(isRemote(m?.id)&&/^\/[a-zA-Z0-9._-]+$/.test(m.image||'')&&Array.isArray(m.genres)){
    const old=byId.get(m.id)
    byId.set(m.id,old?.minutes&&!m.minutes?old:m)
  }
}
export const poster = (id:string) => isRemote(id)?'https://image.tmdb.org/t/p/w500'+byId.get(id)?.image:'./posters/'+id+'.webp'
export const duration = (m:Movie) => !m.minutes?'':Math.floor(m.minutes / 60)+'h'+(m.minutes % 60 ? ' '+m.minutes % 60+'min' : '')
export const genrePool = (selected:Genre[]) => movies.filter(m=> !selected.length || selected.some(g=>m.genres.includes(g))).map(m=>m.id)
export type FilmList = { id: string; name: string; ids:string[] }
export const watchId = 'saved'
export const normalize = (s:string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]/g,'')

