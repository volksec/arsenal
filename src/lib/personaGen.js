// ============================================================
// personaGen.js — Fictional Persona Generator
// For security testing: bug bounty, pentest, QA environments.
// ALL data is 100% fictional. No real person's data is used.
// ============================================================

// ─── Helpers ────────────────────────────────────────────────

function rand(arr) {
  return arr[Math.floor(Math.random() * arr.length)]
}

function randInt(min, max) {
  return Math.floor(Math.random() * (max - min + 1)) + min
}

function pickWeighted(items, weights) {
  const total = weights.reduce((a, b) => a + b, 0)
  let r = Math.random() * total
  for (let i = 0; i < items.length; i++) {
    r -= weights[i]
    if (r <= 0) return items[i]
  }
  return items[items.length - 1]
}

// ─── Password generator ──────────────────────────────────────

export function generatePassword(length = 16) {
  const upper  = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'
  const lower  = 'abcdefghijklmnopqrstuvwxyz'
  const digits = '0123456789'
  const syms   = '!@#$%&*'
  const all    = upper + lower + digits + syms
  // Guarantee at least one of each class
  let pwd = [
    rand([...upper]),
    rand([...upper]),
    rand([...lower]),
    rand([...lower]),
    rand([...digits]),
    rand([...digits]),
    rand([...syms]),
    rand([...syms]),
  ]
  for (let i = pwd.length; i < length; i++) {
    pwd.push(all[Math.floor(Math.random() * all.length)])
  }
  // Fisher-Yates shuffle
  for (let i = pwd.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [pwd[i], pwd[j]] = [pwd[j], pwd[i]]
  }
  return pwd.join('')
}

// ─── Zodiac ──────────────────────────────────────────────────

export function getZodiac(month, day) {
  const signs = [
    { name: 'Capricórnio', end: [1, 19] },
    { name: 'Aquário',     end: [2, 18] },
    { name: 'Peixes',      end: [3, 20] },
    { name: 'Áries',       end: [4, 19] },
    { name: 'Touro',       end: [5, 20] },
    { name: 'Gêmeos',      end: [6, 20] },
    { name: 'Câncer',      end: [7, 22] },
    { name: 'Leão',        end: [8, 22] },
    { name: 'Virgem',      end: [9, 22] },
    { name: 'Libra',       end: [10, 22] },
    { name: 'Escorpião',   end: [11, 21] },
    { name: 'Sagitário',   end: [12, 21] },
    { name: 'Capricórnio', end: [12, 31] },
  ]
  for (const s of signs) {
    if (month < s.end[0] || (month === s.end[0] && day <= s.end[1])) {
      return s.name
    }
  }
  return 'Capricórnio'
}

// ─── English zodiac (for non-BR) ─────────────────────────────

function getZodiacEn(month, day) {
  const signs = [
    { name: 'Capricorn',  end: [1, 19] },
    { name: 'Aquarius',   end: [2, 18] },
    { name: 'Pisces',     end: [3, 20] },
    { name: 'Aries',      end: [4, 19] },
    { name: 'Taurus',     end: [5, 20] },
    { name: 'Gemini',     end: [6, 20] },
    { name: 'Cancer',     end: [7, 22] },
    { name: 'Leo',        end: [8, 22] },
    { name: 'Virgo',      end: [9, 22] },
    { name: 'Libra',      end: [10, 22] },
    { name: 'Scorpio',    end: [11, 21] },
    { name: 'Sagittarius',end: [12, 21] },
    { name: 'Capricorn',  end: [12, 31] },
  ]
  for (const s of signs) {
    if (month < s.end[0] || (month === s.end[0] && day <= s.end[1])) {
      return s.name
    }
  }
  return 'Capricorn'
}

// ─── Birth date ───────────────────────────────────────────────

export function generateBirthDate(minAge, maxAge) {
  const today = new Date()
  const minYear = today.getFullYear() - maxAge
  const maxYear = today.getFullYear() - minAge
  const year  = randInt(minYear, maxYear)
  const month = randInt(1, 12)
  const maxDay = new Date(year, month, 0).getDate()
  const day   = randInt(1, maxDay)
  // Calculate actual age
  const bd = new Date(year, month - 1, day)
  let age = today.getFullYear() - bd.getFullYear()
  const m = today.getMonth() - bd.getMonth()
  if (m < 0 || (m === 0 && today.getDate() < bd.getDate())) age--
  const mm = String(month).padStart(2, '0')
  const dd = String(day).padStart(2, '0')
  return { birthDate: `${year}-${mm}-${dd}`, age, month, day }
}

// ─── Username / Nickname ──────────────────────────────────────

export function generateUsername(firstName, lastName) {
  const f = firstName.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]/g, '')
  const l = lastName.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]/g, '')
  const num = randInt(10, 99)
  const year = randInt(1970, 2003)
  const strategies = [
    `${f}${l}${num}`,
    `${f}.${l}`,
    `${f}_${l}`,
    `${f}${l.charAt(0)}${year}`,
    `${f.charAt(0)}${l}${num}`,
    `${f}${num}`,
    `${l}${f.charAt(0)}${num}`,
    `${f.slice(0, 4)}${l.slice(0, 4)}`,
  ]
  return rand(strategies)
}

export function generateNickname(firstName) {
  const f = firstName.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]/g, '')
  const leetMap = { a: '4', e: '3', i: '1', o: '0', s: '$', t: '7', l: '1', g: '9' }
  const leet = [...f].map(c => (Math.random() > 0.5 && leetMap[c]) ? leetMap[c] : c).join('')
  const suffixes = ['_x', 'xx', '_hk', '_dev', '_sec', '_0x', '_pwn', 'gg', '_64', '_rce', '_ctf', '_r00t']
  return leet + rand(suffixes)
}

// ─── CPF generator (valid check digits) ──────────────────────

export function generateCPF() {
  const n = Array.from({ length: 9 }, () => randInt(0, 9))

  let s1 = 0
  for (let i = 0; i < 9; i++) s1 += n[i] * (10 - i)
  let d1 = (s1 * 10) % 11
  if (d1 === 10 || d1 === 11) d1 = 0

  let s2 = 0
  for (let i = 0; i < 9; i++) s2 += n[i] * (11 - i)
  s2 += d1 * 2
  let d2 = (s2 * 10) % 11
  if (d2 === 10 || d2 === 11) d2 = 0

  const all = [...n, d1, d2]
  return `${all.slice(0,3).join('')}.${all.slice(3,6).join('')}.${all.slice(6,9).join('')}-${all.slice(9).join('')}`
}

// ─── RG generator ────────────────────────────────────────────

export function generateRG() {
  const n = Array.from({ length: 8 }, () => randInt(0, 9))
  const checkChars = '0123456789X'
  const check = rand([...checkChars])
  return `${n.slice(0,2).join('')}.${n.slice(2,5).join('')}.${n.slice(5,8).join('')}-${check}`
}

// ─── Brazilian data ───────────────────────────────────────────

const BR_MALE_NAMES = [
  'João', 'Pedro', 'Lucas', 'Gabriel', 'Matheus', 'Rafael', 'Gustavo', 'Felipe', 'Marcos', 'Paulo',
  'Carlos', 'Eduardo', 'Ricardo', 'Fernando', 'Alexandre', 'Roberto', 'Rodrigo', 'Diego', 'Daniel', 'Thiago',
  'Leonardo', 'Vinicius', 'Henrique', 'Guilherme', 'André', 'Bruno', 'Caio', 'Cauã', 'Davi', 'Enzo',
  'Fábio', 'Giovani', 'Hugo', 'Igor', 'Ivan', 'Jackson', 'Kaio', 'Leandro', 'Luís', 'Marcelo',
  'Nathan', 'Nicolás', 'Otávio', 'Patrick', 'Renan', 'Samuel', 'Tiago', 'Victor', 'Wesley', 'Yuri',
  'Alan', 'Breno', 'Cícero', 'Douglas', 'Edson', 'Fabrício', 'Gilberto', 'Humberto', 'Israel', 'Jonathan'
]

const BR_FEMALE_NAMES = [
  'Ana', 'Maria', 'Larissa', 'Amanda', 'Fernanda', 'Juliana', 'Camila', 'Beatriz', 'Bruna', 'Mariana',
  'Paula', 'Carolina', 'Gabriela', 'Letícia', 'Raquel', 'Sandra', 'Vanessa', 'Patrícia', 'Cristina', 'Aline',
  'Alice', 'Bianca', 'Clara', 'Daniela', 'Elisa', 'Flávia', 'Gisele', 'Helena', 'Isabela', 'Jéssica',
  'Kelly', 'Laura', 'Luísa', 'Marina', 'Natália', 'Olivia', 'Priscila', 'Rebeca', 'Sabrina', 'Tatiana',
  'Valéria', 'Viviane', 'Yasmin', 'Zoe', 'Adriana', 'Bárbara', 'Cecília', 'Débora', 'Eliane', 'Franciele'
]

const BR_SURNAMES = [
  'Silva', 'Santos', 'Oliveira', 'Souza', 'Rodrigues', 'Ferreira', 'Alves', 'Pereira', 'Lima', 'Gomes',
  'Costa', 'Ribeiro', 'Martins', 'Carvalho', 'Almeida', 'Lopes', 'Sousa', 'Fernandes', 'Vieira', 'Barbosa',
  'Rocha', 'Dias', 'Monteiro', 'Cardoso', 'Reis', 'Nascimento', 'Moraes', 'Correia', 'Melo', 'Teixeira',
  'Nunes', 'Freitas', 'Castro', 'Campos', 'Ramos', 'Azevedo', 'Braga', 'Fonseca', 'Cunha', 'Moreira',
  'Macedo', 'Pinto', 'Xavier', 'Mesquita', 'Andrade', 'Borges', 'Araújo', 'Pinheiro', 'Duarte', 'Cavalcante'
]

const BR_MIDDLE_NAMES_M = ['Pedro', 'Henrique', 'Eduardo', 'Luís', 'Carlos', 'Felipe', 'André', 'Ricardo', 'Gustavo', 'Vitor']
const BR_MIDDLE_NAMES_F = ['Maria', 'Ana', 'Carolina', 'Fernanda', 'Cristina', 'Letícia', 'Beatriz', 'Paula', 'Júlia', 'Luísa']

const BR_STATES = [
  { state: 'São Paulo', abbr: 'SP', ddd: ['11','12','13','15','16','17'], cities: ['São Paulo','Campinas','Santos','Guarulhos','Ribeirão Preto','São José dos Campos'] },
  { state: 'Rio de Janeiro', abbr: 'RJ', ddd: ['21','22','24'], cities: ['Rio de Janeiro','Niterói','Petrópolis','Volta Redonda','Macaé'] },
  { state: 'Minas Gerais', abbr: 'MG', ddd: ['31','32','33','34','35','37','38'], cities: ['Belo Horizonte','Uberlândia','Contagem','Juiz de Fora','Montes Claros'] },
  { state: 'Rio Grande do Sul', abbr: 'RS', ddd: ['51','53','54','55'], cities: ['Porto Alegre','Caxias do Sul','Pelotas','Santa Maria','Novo Hamburgo'] },
  { state: 'Paraná', abbr: 'PR', ddd: ['41','42','43','44','45','46'], cities: ['Curitiba','Londrina','Maringá','Ponta Grossa','Cascavel'] },
  { state: 'Bahia', abbr: 'BA', ddd: ['71','73','74','75','77'], cities: ['Salvador','Feira de Santana','Vitória da Conquista','Ilhéus','Juazeiro'] },
  { state: 'Santa Catarina', abbr: 'SC', ddd: ['47','48','49'], cities: ['Florianópolis','Joinville','Blumenau','Chapecó','Criciúma'] },
  { state: 'Goiás', abbr: 'GO', ddd: ['62','64'], cities: ['Goiânia','Aparecida de Goiânia','Anápolis','Rio Verde'] },
  { state: 'Pernambuco', abbr: 'PE', ddd: ['81','87'], cities: ['Recife','Caruaru','Petrolina','Olinda','Paulista'] },
  { state: 'Ceará', abbr: 'CE', ddd: ['85','88'], cities: ['Fortaleza','Caucaia','Juazeiro do Norte','Sobral','Maracanaú'] },
  { state: 'Pará', abbr: 'PA', ddd: ['91','93','94'], cities: ['Belém','Santarém','Ananindeua','Marabá'] },
  { state: 'Amazonas', abbr: 'AM', ddd: ['92','97'], cities: ['Manaus','Parintins','Itacoatiara'] },
  { state: 'Espírito Santo', abbr: 'ES', ddd: ['27','28'], cities: ['Vitória','Serra','Cariacica','Cachoeiro de Itapemirim'] },
  { state: 'Mato Grosso', abbr: 'MT', ddd: ['65','66'], cities: ['Cuiabá','Várzea Grande','Rondonópolis'] },
  { state: 'Mato Grosso do Sul', abbr: 'MS', ddd: ['67'], cities: ['Campo Grande','Dourados','Três Lagoas'] },
  { state: 'Rio Grande do Norte', abbr: 'RN', ddd: ['84'], cities: ['Natal','Mossoró','Parnamirim'] },
  { state: 'Piauí', abbr: 'PI', ddd: ['86','89'], cities: ['Teresina','Parnaíba','Picos'] },
  { state: 'Alagoas', abbr: 'AL', ddd: ['82'], cities: ['Maceió','Arapiraca','Palmeira dos Índios'] },
  { state: 'Paraíba', abbr: 'PB', ddd: ['83'], cities: ['João Pessoa','Campina Grande','Santa Rita'] },
  { state: 'Sergipe', abbr: 'SE', ddd: ['79'], cities: ['Aracaju','Lagarto','Nossa Senhora do Socorro'] },
  { state: 'Rondônia', abbr: 'RO', ddd: ['69'], cities: ['Porto Velho','Ji-Paraná','Ariquemes'] },
  { state: 'Tocantins', abbr: 'TO', ddd: ['63'], cities: ['Palmas','Araguaína','Gurupi'] },
  { state: 'Maranhão', abbr: 'MA', ddd: ['98','99'], cities: ['São Luís','Imperatriz','Timon'] },
  { state: 'Acre', abbr: 'AC', ddd: ['68'], cities: ['Rio Branco','Cruzeiro do Sul'] },
  { state: 'Amapá', abbr: 'AP', ddd: ['96'], cities: ['Macapá','Santana'] },
  { state: 'Roraima', abbr: 'RR', ddd: ['95'], cities: ['Boa Vista','Rorainópolis'] },
  { state: 'Distrito Federal', abbr: 'DF', ddd: ['61'], cities: ['Brasília','Taguatinga','Ceilândia','Samambaia'] },
]

const BR_STREET_PREFIXES = ['Rua', 'Avenida', 'Travessa', 'Alameda', 'Praça', 'Estrada', 'Via', 'Rodovia', 'Boulevard', 'Largo']

const BR_STREET_NAMES = [
  'das Flores', 'das Palmeiras', 'do Cruzeiro', 'da Liberdade', 'da Paz', 'do Comércio', 'dos Bandeirantes',
  'da República', 'das Acácias', 'do Carmo', 'Barão de Itapura', 'Dom Pedro I', 'Santos Dumont', 'Tiradentes',
  'Sete de Setembro', 'Marechal Deodoro', 'Pedro Álvares Cabral', 'Duque de Caxias', 'Getúlio Vargas',
  'Presidente Kennedy', 'das Hortênsias', 'das Magnólias', 'dos Cravos', 'das Orquídeas', 'das Rosas',
  'dos Girassóis', 'das Violetas', 'das Bromélias', 'da Saudade', 'da Esperança', 'do Progresso',
  'da Indústria', 'do Trabalho', 'da Cultura', 'da Juventude', 'da Saúde', 'da Harmonia', 'da Amizade',
  'da União', 'do Horizonte', 'do Vale', 'da Serra', 'do Rio', 'da Praia', 'do Mar', 'da Floresta',
  'do Campo', 'da Colina', 'dos Pinheiros', 'das Castanheiras'
]

const BR_NEIGHBORHOODS = [
  'Centro', 'Jardim Paulista', 'Vila Nova', 'Bela Vista', 'Jardim América', 'Moema', 'Pinheiros', 'Lapa',
  'Santana', 'Vila Mariana', 'Tijuca', 'Botafogo', 'Ipanema', 'Leblon', 'Copacabana', 'Barra da Tijuca',
  'Savassi', 'Funcionários', 'São Lucas', 'Buritis', 'Moinhos de Vento', 'Boa Viagem', 'Casa Forte',
  'Miramar', 'Aldeota', 'Meireles', 'Montese', 'Umarizal', 'Batista Campos', 'Santa Teresa',
  'Jardim Camburi', 'Praia do Canto', 'Barro Vermelho', 'Pitimbu', 'Lagoa Nova', 'Centro Sul',
  'Bucarein', 'América', 'Victor Konder'
]

const BR_EMAIL_DOMAINS = [
  'gmail.com', 'yahoo.com.br', 'hotmail.com', 'outlook.com.br', 'icloud.com',
  'protonmail.com', 'bol.com.br', 'uol.com.br', 'terra.com.br'
]

const BR_RELIGIONS = [
  'Católico', 'Evangélico', 'Espírita', 'Sem religião', 'Budista', 'Umbandista',
  'Agnóstico', 'Ateu', 'Judaico', 'Islâmico', 'Adventista', 'Candomblecista'
]

const BLOOD_TYPES = ['O+', 'A+', 'B+', 'AB+', 'O-', 'A-', 'B-', 'AB-']
const BLOOD_WEIGHTS = [38, 34, 9, 3, 7, 6, 2, 1]

const FAVORITE_COLORS = [
  'Azul', 'Verde', 'Vermelho', 'Roxo', 'Laranja', 'Amarelo', 'Rosa', 'Preto',
  'Branco', 'Ciano', 'Turquesa', 'Dourado', 'Prata', 'Bege', 'Cinza', 'Vinho'
]

// ─── International data ───────────────────────────────────────

const INTL_DATA = {
  US: {
    maleNames:   ['James','John','Robert','Michael','William','David','Richard','Joseph','Thomas','Charles','Christopher','Daniel','Matthew','Anthony','Mark','Donald','Steven','Paul','Andrew','Joshua','Kenneth','Kevin','Brian','George','Timothy'],
    femaleNames: ['Mary','Patricia','Jennifer','Linda','Barbara','Elizabeth','Susan','Jessica','Sarah','Karen','Lisa','Nancy','Betty','Margaret','Sandra','Ashley','Dorothy','Kimberly','Emily','Donna','Michelle','Carol','Amanda','Melissa','Deborah'],
    surnames:    ['Smith','Johnson','Williams','Brown','Jones','Garcia','Miller','Davis','Rodriguez','Martinez','Hernandez','Lopez','Gonzalez','Wilson','Anderson','Thomas','Taylor','Moore','Jackson','Martin','Lee','Perez','Thompson','White','Harris'],
    cities:      ['New York','Los Angeles','Chicago','Houston','Phoenix','Philadelphia','San Antonio','San Diego','Dallas','San Jose','Austin','Jacksonville','Fort Worth','Columbus','Charlotte'],
    phone:       (ddd) => `+1 (555) ${randInt(100,999)}-${randInt(1000,9999)}`,
    idType:      'SSN',
    idGen:       () => `${randInt(100,999)}-${randInt(10,99)}-${randInt(1000,9999)}`,
    emailDomains:['gmail.com','yahoo.com','outlook.com','hotmail.com','icloud.com','protonmail.com'],
    nationality: 'American',
    currency:    'USD',
  },
  GB: {
    maleNames:   ['Oliver','George','Harry','Jack','Jacob','Noah','Charlie','Alfie','Freddie','Oscar','Archie','Leo','Muhammad','Ethan','Thomas','Isaac','Alexander','Lucas','Mason','James','William','Henry','Edward','Sebastian','Theodore'],
    femaleNames: ['Olivia','Amelia','Isla','Ava','Emily','Isabella','Mia','Poppy','Ella','Lily','Sophia','Grace','Freya','Layla','Charlotte','Sienna','Daisy','Evie','Alice','Florence','Millie','Willow','Harriet','Ruby','Rosie'],
    surnames:    ['Smith','Jones','Williams','Taylor','Brown','Davies','Evans','Wilson','Thomas','Roberts','Johnson','Lewis','Walker','Robinson','Wood','Thompson','White','Watson','Jackson','Wright','Green','Harris','Cooper','King','Lee'],
    cities:      ['London','Birmingham','Manchester','Leeds','Glasgow','Liverpool','Bristol','Sheffield','Edinburgh','Leicester','Coventry','Bradford','Nottingham','Cardiff','Belfast'],
    phone:       () => `+44 7${randInt(100,999)} ${randInt(100,999)} ${randInt(1000,9999)}`,
    idType:      'NI Number',
    idGen:       () => { const l='ABCEGHJKLMNOPRSTWXYZ'; return `${rand([...l])}${rand([...l])} ${randInt(10,99)} ${randInt(10,99)} ${randInt(10,99)} ${rand(['A','B','C','D'])}` },
    emailDomains:['gmail.com','yahoo.co.uk','hotmail.co.uk','outlook.com','btinternet.com','sky.com'],
    nationality: 'British',
    currency:    'GBP',
  },
  DE: {
    maleNames:   ['Lukas','Jonas','Leon','Luca','Finn','Noah','Ben','Elias','Paul','Felix','Maximilian','Julian','Jan','Niklas','Moritz','Fabian','Tobias','Daniel','Stefan','Michael','Klaus','Hans','Peter','Markus','Thomas'],
    femaleNames: ['Emma','Mia','Hannah','Sofia','Lena','Anna','Marie','Lea','Laura','Leonie','Julia','Katharina','Sarah','Lisa','Claudia','Sandra','Nicole','Stefanie','Petra','Monika','Christina','Sabine','Karin','Andrea','Brigitte'],
    surnames:    ['Müller','Schmidt','Schneider','Fischer','Weber','Meyer','Wagner','Becker','Schulz','Hoffmann','Schäfer','Koch','Bauer','Richter','Klein','Wolf','Schröder','Neumann','Schwarz','Zimmermann','Braun','Krüger','Hofmann','Hartmann','Lange'],
    cities:      ['Berlin','Hamburg','München','Köln','Frankfurt','Stuttgart','Düsseldorf','Leipzig','Dortmund','Essen','Bremen','Dresden','Hannover','Nürnberg','Duisburg'],
    phone:       () => `+49 ${rand(['30','40','89','221','69','711'])} ${randInt(10000,99999)}${randInt(10,99)}`,
    idType:      'Personalausweis',
    idGen:       () => `${rand('ABCDEFGHIJKLMNOPQRSTUVWXYZ')}${rand('ABCDEFGHIJKLMNOPQRSTUVWXYZ')}${rand('ABCDEFGHIJKLMNOPQRSTUVWXYZ')}${randInt(1000000,9999999)}`,
    emailDomains:['gmail.com','yahoo.de','gmx.de','web.de','t-online.de','outlook.de'],
    nationality: 'German',
    currency:    'EUR',
  },
  FR: {
    maleNames:   ['Gabriel','Léo','Raphaël','Louis','Lucas','Hugo','Arthur','Tom','Théo','Mathis','Ethan','Noa','Adam','Luca','Mohamed','Nathan','Alexis','Nicolas','Baptiste','Antoine','Thomas','Julien','Pierre','Maxime','Clément'],
    femaleNames: ['Emma','Jade','Louise','Manon','Camille','Chloé','Inès','Léa','Mia','Nina','Ambre','Lola','Alice','Mathilde','Juliette','Zoé','Clara','Sarah','Charlotte','Pauline','Marine','Lucie','Céline','Sophie','Margot'],
    surnames:    ['Martin','Bernard','Dubois','Thomas','Robert','Richard','Petit','Durand','Leroy','Moreau','Simon','Laurent','Lefebvre','Michel','Garcia','David','Bertrand','Roux','Vincent','Fournier','Morel','Girard','André','Lefèvre','Mercier'],
    cities:      ['Paris','Marseille','Lyon','Toulouse','Nice','Nantes','Strasbourg','Montpellier','Bordeaux','Lille','Rennes','Reims','Le Havre','Saint-Étienne','Toulon'],
    phone:       () => `+33 ${randInt(6,7)} ${randInt(10,99)} ${randInt(10,99)} ${randInt(10,99)} ${randInt(10,99)}`,
    idType:      "Carte d'identité",
    idGen:       () => `${randInt(100000000000000,999999999999999)}`,
    emailDomains:['gmail.com','yahoo.fr','orange.fr','free.fr','sfr.fr','hotmail.fr'],
    nationality: 'French',
    currency:    'EUR',
  },
  ES: {
    maleNames:   ['Daniel','Pablo','Alejandro','David','Adrián','Javier','Sergio','Carlos','Diego','Álvaro','Miguel','Luis','Jorge','Mario','Marcos','Antonio','Manuel','José','Francisco','Rafael','Gonzalo','Víctor','Rubén','Roberto','Cristian'],
    femaleNames: ['Lucía','Sofía','María','Martina','Paula','Valentina','Alba','Mía','Sara','Noa','Carla','Andrea','Laura','Ana','Elena','Isabel','Carmen','Cristina','Natalia','Patricia','Raquel','Silvia','Verónica','Eva','Rosa'],
    surnames:    ['García','Martínez','López','Sánchez','González','Pérez','Rodríguez','Fernández','Jiménez','Ruiz','Hernández','Díaz','Moreno','Álvarez','Romero','Alonso','Navarro','Torres','Domínguez','Vázquez','Ramos','Gil','Serrano','Molina','Blanco'],
    cities:      ['Madrid','Barcelona','Valencia','Sevilla','Zaragoza','Málaga','Murcia','Palma','Las Palmas','Bilbao','Alicante','Córdoba','Valladolid','Vigo','Gijón'],
    phone:       () => `+34 ${rand(['6','7'])}${randInt(10,99)} ${randInt(100,999)} ${randInt(100,999)}`,
    idType:      'DNI',
    idGen:       () => { const letters='TRWAGMYFPDXBNJZSQVHLCKE'; const n=randInt(10000000,99999999); return `${n}${letters[n%23]}` },
    emailDomains:['gmail.com','yahoo.es','hotmail.es','outlook.es','telefonica.net'],
    nationality: 'Spanish',
    currency:    'EUR',
  },
  IT: {
    maleNames:   ['Francesco','Alessandro','Andrea','Matteo','Lorenzo','Luca','Riccardo','Marco','Simone','Federico','Davide','Stefano','Roberto','Paolo','Antonio','Mario','Giovanni','Giuseppe','Enrico','Fabio','Nicola','Vincenzo','Salvatore','Luigi','Pietro'],
    femaleNames: ['Sofia','Aurora','Giulia','Emma','Martina','Giorgia','Alice','Chiara','Sara','Valentina','Laura','Francesca','Alessia','Elena','Serena','Paola','Roberta','Silvia','Monica','Federica','Claudia','Michela','Cristina','Veronica','Ilaria'],
    surnames:    ['Rossi','Ferrari','Esposito','Bianchi','Romano','Colombo','Ricci','Marino','Greco','Bruno','Gallo','Conti','De Luca','Mancini','Costa','Giordano','Rizzo','Lombardi','Moretti','Barbieri','Fontana','Santoro','Mariani','Rinaldi','Caruso'],
    cities:      ['Roma','Milano','Napoli','Torino','Palermo','Genova','Bologna','Firenze','Bari','Catania','Venezia','Verona','Messina','Padova','Trieste'],
    phone:       () => `+39 3${randInt(10,99)} ${randInt(100,999)} ${randInt(1000,9999)}`,
    idType:      'Codice Fiscale',
    idGen:       () => {
      const l='ABCDEFGHIJKLMNOPQRSTUVWXYZ'
      return `${rand([...l])}${rand([...l])}${rand([...l])}${randInt(10,99)}${rand([...l])}${randInt(10,99)}${rand([...l])}${randInt(100,999)}${rand([...l])}`
    },
    emailDomains:['gmail.com','yahoo.it','hotmail.it','libero.it','virgilio.it'],
    nationality: 'Italian',
    currency:    'EUR',
  },
  PT: {
    maleNames:   ['João','Pedro','Miguel','André','Rafael','Diogo','Tiago','Rui','Carlos','Hugo','Nuno','Ricardo','Sérgio','António','Luís','Paulo','Daniel','Filipe','Bruno','Gonçalo','Rodrigo','Henrique','Francisco','Afonso','Tomás'],
    femaleNames: ['Ana','Sofia','Maria','Beatriz','Inês','Catarina','Mariana','Filipa','Joana','Carolina','Marta','Raquel','Sandra','Patrícia','Vanessa','Cristina','Paula','Rita','Isabel','Andreia','Mónica','Liliana','Cátia','Susana','Vera'],
    surnames:    ['Silva','Santos','Ferreira','Pereira','Oliveira','Costa','Rodrigues','Martins','Jesus','Sousa','Fernandes','Gonçalves','Gomes','Lopes','Marques','Alves','Almeida','Ribeiro','Pinto','Carvalho','Teixeira','Moreira','Correia','Mendes','Nunes'],
    cities:      ['Lisboa','Porto','Vila Nova de Gaia','Amadora','Braga','Setúbal','Almada','Coimbra','Funchal','Cascais','Loures','Guimarães','Matosinhos','Sintra','Seixal'],
    phone:       () => `+351 9${rand(['1','2','3','6'])} ${randInt(100,999)} ${randInt(1000,9999)}`,
    idType:      'Cartão de Cidadão',
    idGen:       () => `${randInt(10000000,99999999)} ${randInt(0,9)} ${rand('ABCDEFGHIJKLMNOPQRSTUVWXYZ')}${rand('ABCDEFGHIJKLMNOPQRSTUVWXYZ')}${randInt(0,9)}`,
    emailDomains:['gmail.com','yahoo.pt','hotmail.com','sapo.pt','outlook.pt'],
    nationality: 'Portuguese',
    currency:    'EUR',
  },
  AU: {
    maleNames:   ['Oliver','William','Jack','Noah','Thomas','James','Liam','Ethan','Lucas','Mason','Henry','Alexander','Hugo','Charlie','Samuel','Benjamin','Archer','Harrison','Logan','Sebastian','Daniel','Matthew','Ryan','Nathan','Dylan'],
    femaleNames: ['Olivia','Charlotte','Amelia','Ava','Mia','Isabella','Sophie','Chloe','Emily','Grace','Zoe','Lily','Emma','Ella','Sienna','Georgia','Willow','Ruby','Harper','Evie','Isabelle','Sophia','Scarlett','Lucy','Isla'],
    surnames:    ['Smith','Jones','Williams','Brown','Wilson','Taylor','Johnson','White','Martin','Anderson','Thompson','Nguyen','Thomas','Walker','Harris','Lee','Ryan','Robinson','Kelly','King','Davis','Baker','Evans','Mitchell','Collins'],
    cities:      ['Sydney','Melbourne','Brisbane','Perth','Adelaide','Gold Coast','Canberra','Newcastle','Wollongong','Logan City','Geelong','Hobart','Townsville','Cairns','Darwin'],
    phone:       () => `+61 4${randInt(10,99)} ${randInt(100,999)} ${randInt(100,999)}`,
    idType:      'Medicare Number',
    idGen:       () => `${randInt(2,6)}${randInt(100,999)} ${randInt(10,99)}${randInt(100,999)} ${randInt(1,9)} ${randInt(1,9)}`,
    emailDomains:['gmail.com','yahoo.com.au','hotmail.com','outlook.com.au','bigpond.com'],
    nationality: 'Australian',
    currency:    'AUD',
  },
  CA: {
    maleNames:   ['Liam','Noah','Oliver','Ethan','William','James','Benjamin','Lucas','Mason','Logan','Alexander','Jacob','Daniel','Henry','Jackson','Sebastian','Owen','Gabriel','Carter','Jayden','Ryan','Nathan','Dylan','Evan','Connor'],
    femaleNames: ['Emma','Olivia','Ava','Sophia','Isabella','Charlotte','Amelia','Mia','Abigail','Emily','Madison','Elizabeth','Sofia','Avery','Ella','Scarlett','Grace','Victoria','Riley','Aria','Lily','Aubrey','Zoey','Penelope','Layla'],
    surnames:    ['Smith','Brown','Tremblay','Martin','Roy','Wilson','MacDonald','Gagnon','Johnson','Taylor','Jones','Williams','Bouchard','Côté','Leblanc','Fortin','Gauthier','Morin','Lavoie','Beaulieu','Ouellet','Belanger','Simard','Girard','Pelletier'],
    cities:      ['Toronto','Montreal','Calgary','Ottawa','Edmonton','Mississauga','Winnipeg','Vancouver','Brampton','Hamilton','Quebec City','Surrey','Laval','Halifax','London'],
    phone:       () => `+1 (${randInt(200,999)}) ${randInt(200,999)}-${randInt(1000,9999)}`,
    idType:      'SIN',
    idGen:       () => `${randInt(100,999)} ${randInt(100,999)} ${randInt(100,999)}`,
    emailDomains:['gmail.com','yahoo.ca','hotmail.com','outlook.com','rogers.com'],
    nationality: 'Canadian',
    currency:    'CAD',
  },
  AR: {
    maleNames:   ['Santiago','Benjamín','Mateo','Tomás','Agustín','Franco','Ignacio','Nicolás','Luciano','Facundo','Rodrigo','Gonzalo','Esteban','Pablo','Hernán','Mariano','Leandro','Cristian','Andrés','Mauricio','Alejandro','Sergio','Leonardo','Federico','Ricardo'],
    femaleNames: ['Valentina','Isabella','Martina','Sofía','Victoria','Luciana','Florencia','Camila','Agustina','Celeste','Vanesa','Carolina','Natalia','Daniela','Verónica','Laura','Fernanda','Claudia','Adriana','Silvana','Romina','Karina','Lorena','Paula','Cecilia'],
    surnames:    ['González','Rodríguez','Gómez','Fernández','López','Martínez','García','Pérez','Sánchez','Romero','Sosa','Torres','Álvarez','Ruiz','Díaz','Suárez','Medina','Herrera','Aguilar','Pereyra','Gutiérrez','Castro','Ramos','Vargas','Molina'],
    cities:      ['Buenos Aires','Córdoba','Rosario','Mendoza','Tucumán','La Plata','Mar del Plata','Salta','Santa Fe','San Juan','Resistencia','Neuquén','Corrientes','Posadas','Santiago del Estero'],
    phone:       () => `+54 9 11 ${randInt(1000,9999)}-${randInt(1000,9999)}`,
    idType:      'DNI',
    idGen:       () => `${randInt(10000000,99999999)}`,
    emailDomains:['gmail.com','yahoo.com.ar','hotmail.com','outlook.com','fibertel.com.ar'],
    nationality: 'Argentine',
    currency:    'ARS',
  },
  MX: {
    maleNames:   ['Miguel','José','Juan','Carlos','Luis','Alejandro','Daniel','David','Jorge','Ángel','Gerardo','Eduardo','Fernando','Pablo','Andrés','Ricardo','Francisco','Manuel','Roberto','Héctor','Mario','Javier','Iván','Sergio','Gustavo'],
    femaleNames: ['María','Sofía','Valentina','Camila','Isabella','Fernanda','Valeria','Daniela','Natalia','Alejandra','Paulina','Gabriela','Andrea','Karen','Claudia','Mónica','Brenda','Paola','Karla','Patricia','Diana','Lorena','Verónica','Mariana','Jessica'],
    surnames:    ['Hernández','García','Martínez','López','González','Pérez','Sánchez','Ramírez','Torres','Flores','Rivera','Gómez','Díaz','Reyes','Cruz','Morales','Ortiz','Gutiérrez','Chávez','Ramos','Jiménez','Domínguez','Vargas','Ruiz','Mendoza'],
    cities:      ['Ciudad de México','Guadalajara','Monterrey','Puebla','Toluca','Tijuana','León','Juárez','Zapopan','Nezahualcóyotl','Mérida','San Luis Potosí','Aguascalientes','Hermosillo','Mexicali'],
    phone:       () => `+52 1 ${randInt(200,999)} ${randInt(100,999)} ${randInt(1000,9999)}`,
    idType:      'CURP',
    idGen:       () => {
      const l='ABCDEFGHIJKLMNOPQRSTUVWXYZ'
      return `${rand([...l])}${rand([...l])}${rand([...l])}${rand([...l])}${randInt(60,99)}${String(randInt(1,12)).padStart(2,'0')}${String(randInt(1,28)).padStart(2,'0')}${rand(['H','M'])}${rand([...l])}${rand([...l])}${rand([...l])}${rand([...l])}${rand([...l])}${rand([...l])}${randInt(10,99)}`
    },
    emailDomains:['gmail.com','yahoo.com.mx','hotmail.com','outlook.com','live.com.mx'],
    nationality: 'Mexican',
    currency:    'MXN',
  },
  CO: {
    maleNames:   ['Santiago','Sebastián','Mateo','Samuel','Julián','Juan','Diego','Daniel','David','Alejandro','Andrés','Felipe','Nicolás','Ricardo','Carlos','Miguel','Sergio','Camilo','Esteban','Iván','Gabriel','Cristian','Mauricio','Hernán','Pablo'],
    femaleNames: ['Valentina','Isabella','Daniela','Sofía','Camila','Laura','María','Sara','Natalia','Andrea','Paola','Juliana','Carolina','Marcela','Adriana','Claudia','Ximena','Vanessa','Monica','Alejandra','Paula','Catalina','Manuela','Luisa','Ana'],
    surnames:    ['García','Rodríguez','González','Martínez','Hernández','López','Pérez','Sánchez','Ramírez','Torres','Flores','Rivera','Gómez','Díaz','Castro','Morales','Ortiz','Vargas','Ruiz','Mendoza','Guerrero','Parra','Medina','Restrepo','Ospina'],
    cities:      ['Bogotá','Medellín','Cali','Barranquilla','Cartagena','Cúcuta','Bucaramanga','Pereira','Santa Marta','Ibagué','Pasto','Manizales','Neiva','Villavicencio','Armenia'],
    phone:       () => `+57 3${rand(['0','1','2','4','5'])}${randInt(10,99)} ${randInt(100,999)} ${randInt(1000,9999)}`,
    idType:      'Cédula',
    idGen:       () => `${randInt(100000,999999)}${randInt(100,999)}`,
    emailDomains:['gmail.com','yahoo.com','hotmail.com','outlook.com','une.net.co'],
    nationality: 'Colombian',
    currency:    'COP',
  },
  JP: {
    maleNames:   ['Haruto','Sota','Yuki','Kaito','Hayato','Ryusei','Takumi','Yuto','Ren','Sho','Kei','Ryo','Daiki','Naoki','Tatsuya','Kenichi','Hiroshi','Akira','Makoto','Satoshi','Kenji','Taro','Jiro','Shinji','Kazuki'],
    femaleNames: ['Yui','Hana','Riko','Aoi','Hina','Miyu','Sakura','Nana','Yuna','Mei','Rina','Saki','Mio','Yuka','Nozomi','Haruka','Ayaka','Mika','Kana','Reika','Akemi','Yukari','Tomoko','Keiko','Yoko'],
    surnames:    ['Sato','Suzuki','Takahashi','Tanaka','Watanabe','Ito','Yamamoto','Nakamura','Kobayashi','Kato','Yoshida','Yamada','Sasaki','Yamaguchi','Matsumoto','Inoue','Kimura','Hayashi','Shimizu','Yamazaki','Mori','Abe','Ikeda','Hashimoto','Yamashita'],
    cities:      ['Tokyo','Yokohama','Osaka','Nagoya','Sapporo','Kobe','Kyoto','Fukuoka','Kawasaki','Saitama','Hiroshima','Sendai','Chiba','Kitakyushu','Sakai'],
    phone:       () => `+81 ${rand(['3','6','11','52','6','92'])} ${randInt(1000,9999)} ${randInt(1000,9999)}`,
    idType:      'My Number',
    idGen:       () => `${randInt(1000,9999)} ${randInt(1000,9999)} ${randInt(1000,9999)}`,
    emailDomains:['gmail.com','yahoo.co.jp','hotmail.co.jp','docomo.ne.jp','softbank.ne.jp'],
    nationality: 'Japanese',
    currency:    'JPY',
  },
}

// ─── Supported countries ──────────────────────────────────────

export const SUPPORTED_COUNTRIES = [
  { code: 'BR', name: 'Brasil',          flag: '🇧🇷' },
  { code: 'US', name: 'United States',   flag: '🇺🇸' },
  { code: 'GB', name: 'United Kingdom',  flag: '🇬🇧' },
  { code: 'DE', name: 'Germany',         flag: '🇩🇪' },
  { code: 'FR', name: 'France',          flag: '🇫🇷' },
  { code: 'ES', name: 'Spain',           flag: '🇪🇸' },
  { code: 'IT', name: 'Italy',           flag: '🇮🇹' },
  { code: 'PT', name: 'Portugal',        flag: '🇵🇹' },
  { code: 'AU', name: 'Australia',       flag: '🇦🇺' },
  { code: 'CA', name: 'Canada',          flag: '🇨🇦' },
  { code: 'AR', name: 'Argentina',       flag: '🇦🇷' },
  { code: 'MX', name: 'México',          flag: '🇲🇽' },
  { code: 'CO', name: 'Colombia',        flag: '🇨🇴' },
  { code: 'JP', name: 'Japan',           flag: '🇯🇵' },
]

// ─── Brazilian persona ────────────────────────────────────────

function buildBrazilianPersona(sex, minAge, maxAge, id) {
  const isMale = sex === 'M'
  const firstName = rand(isMale ? BR_MALE_NAMES : BR_FEMALE_NAMES)
  const lastName1 = rand(BR_SURNAMES)
  const lastName2 = rand(BR_SURNAMES)
  const middleName = rand(isMale ? BR_MIDDLE_NAMES_M : BR_MIDDLE_NAMES_F)
  const fullName   = `${firstName} ${middleName} ${lastName1}`
  const displayLastName = lastName1

  const stateData = rand(BR_STATES)
  const city = rand(stateData.cities)
  const ddd  = rand(stateData.ddd)

  const num    = randInt(1, 9999)
  const street = `${rand(BR_STREET_PREFIXES)} ${rand(BR_STREET_NAMES)}, ${num} - ${rand(BR_NEIGHBORHOODS)}`
  const zip    = `${randInt(10000,99999)}-${String(randInt(0,999)).padStart(3,'0')}`

  const { birthDate, age, month, day } = generateBirthDate(minAge, maxAge)
  const zodiac   = getZodiac(month, day)

  const fnNorm = firstName.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g,'').replace(/[^a-z]/g,'')
  const lnNorm = lastName1.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g,'').replace(/[^a-z]/g,'')
  const birthYear = birthDate.slice(0,4)

  const emailUser1 = `${fnNorm}.${lnNorm}${birthYear.slice(2)}`
  const domain1    = rand(BR_EMAIL_DOMAINS)
  const domain2    = rand(BR_EMAIL_DOMAINS.filter(d => d !== domain1))

  const phone1Phone = `(${ddd}) ${randInt(2,5)}${randInt(100,999)}-${randInt(1000,9999)}`
  const phone1Mobile= `(${ddd}) 9 ${randInt(6,9)}${randInt(100,999)}-${randInt(1000,9999)}`

  const heightCm = isMale ? randInt(165, 192) : randInt(155, 178)
  const weightKg = isMale ? randInt(62, 95)   : randInt(48, 78)

  const bloodType = pickWeighted(BLOOD_TYPES, BLOOD_WEIGHTS)

  const fatherFN  = rand(BR_MALE_NAMES)
  const fatherLN  = lastName1
  const motherFN  = rand(BR_FEMALE_NAMES)
  const motherLN1 = rand(BR_SURNAMES)
  const motherLN2 = lastName1

  return {
    id,
    firstName,
    lastName: displayLastName,
    fullName,
    username: generateUsername(firstName, lastName1),
    nickname: generateNickname(firstName),
    sex,
    birthDate,
    age,
    zodiac,
    country: 'BR',
    countryName: 'Brasil',
    nationality: isMale ? 'Brasileiro' : 'Brasileira',
    state: stateData.state,
    stateAbbr: stateData.abbr,
    city,
    zipCode: zip,
    address: street,
    cpf: generateCPF(),
    rg: generateRG(),
    email: `${emailUser1}@${domain1}`,
    email2: `${fnNorm}${lnNorm}@${domain2}`,
    phone: phone1Phone,
    mobile: phone1Mobile,
    height: `${(heightCm / 100).toFixed(2)}m`,
    weight: `${weightKg}kg`,
    bloodType,
    religion: rand(BR_RELIGIONS),
    favoriteColor: rand(FAVORITE_COLORS),
    password: generatePassword(randInt(14, 18)),
    fatherName: `${fatherFN} ${fatherLN}`,
    motherName: `${motherFN} ${motherLN1} ${motherLN2}`,
    generatedAt: new Date().toISOString(),
  }
}

// ─── International persona ────────────────────────────────────

function buildInternationalPersona(countryCode, sex, minAge, maxAge, id) {
  const d = INTL_DATA[countryCode]
  if (!d) return null

  const countryInfo = SUPPORTED_COUNTRIES.find(c => c.code === countryCode)

  const firstName = rand(sex === 'M' ? d.maleNames : d.femaleNames)
  const lastName  = rand(d.surnames)
  const fullName  = `${firstName} ${lastName}`

  const city = rand(d.cities)

  const { birthDate, age, month, day } = generateBirthDate(minAge, maxAge)
  const zodiac = getZodiacEn(month, day)

  const fnNorm = firstName.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g,'').replace(/[^a-z0-9]/g,'')
  const lnNorm = lastName.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g,'').replace(/[^a-z0-9]/g,'')
  const birthYear = birthDate.slice(0,4)

  const domain1 = rand(d.emailDomains)
  const domain2 = rand(d.emailDomains.filter(dm => dm !== domain1) || d.emailDomains)
  const emailUser1 = `${fnNorm}.${lnNorm}${birthYear.slice(2)}`

  const heightCm = sex === 'M' ? randInt(167, 193) : randInt(156, 178)
  const weightKg = sex === 'M' ? randInt(63, 98)   : randInt(49, 80)

  const bloodType = pickWeighted(BLOOD_TYPES, BLOOD_WEIGHTS)

  const fatherFirst = rand(d.maleNames)
  const motherFirst = rand(d.femaleNames)

  return {
    id,
    firstName,
    lastName,
    fullName,
    username: generateUsername(firstName, lastName),
    nickname: generateNickname(firstName),
    sex,
    birthDate,
    age,
    zodiac,
    country: countryCode,
    countryName: countryInfo?.name || countryCode,
    nationality: d.nationality,
    state: '',
    stateAbbr: '',
    city,
    zipCode: '',
    address: '',
    [`id${d.idType.replace(/[^a-zA-Z]/g,'')}`]: d.idGen(),
    idType: d.idType,
    idNumber: d.idGen(),
    email: `${emailUser1}@${domain1}`,
    email2: `${fnNorm}${lnNorm}@${domain2}`,
    phone: d.phone(),
    mobile: d.phone(),
    height: `${(heightCm / 100).toFixed(2)}m`,
    weight: `${weightKg}kg`,
    bloodType,
    religion: rand(['Christian','Catholic','Protestant','None','Buddhist','Muslim','Jewish','Hindu','Agnostic','Atheist']),
    favoriteColor: rand(['Blue','Green','Red','Purple','Orange','Yellow','Pink','Black','White','Cyan','Teal','Gold','Silver','Gray']),
    password: generatePassword(randInt(14, 18)),
    fatherName: `${fatherFirst} ${lastName}`,
    motherName: `${motherFirst} ${rand(d.surnames)}`,
    generatedAt: new Date().toISOString(),
  }
}

// ─── Main export ──────────────────────────────────────────────

export function generatePersonas(options = {}) {
  let {
    country = 'BR',
    sex     = 'random',
    minAge  = 18,
    maxAge  = 45,
    qty     = 5,
  } = options

  // Validate
  qty    = Math.max(1, Math.min(100, Math.round(qty)))
  minAge = Math.max(16, Math.round(minAge))
  maxAge = Math.min(100, Math.round(maxAge))
  if (minAge > maxAge) minAge = maxAge

  const validCountry = SUPPORTED_COUNTRIES.find(c => c.code === country)
  if (!validCountry) country = 'BR'

  if (!['M','F','random'].includes(sex)) sex = 'random'

  const results = []

  for (let i = 0; i < qty; i++) {
    const personaSex = sex === 'random' ? (Math.random() > 0.5 ? 'M' : 'F') : sex
    const id = `persona_${Date.now().toString(36)}_${Math.random().toString(36).slice(2,8)}_${i}`

    let persona
    if (country === 'BR') {
      persona = buildBrazilianPersona(personaSex, minAge, maxAge, id)
    } else {
      persona = buildInternationalPersona(country, personaSex, minAge, maxAge, id)
    }

    if (persona) results.push(persona)
  }

  return results
}
