"""
Persona generation module — fictional identities for security testing.
Mirrors the client-side personaGen.js algorithm in Python.
"""
import random
import math
import string
import re
from datetime import date, timedelta
from dataclasses import dataclass, field, asdict
from typing import Literal

# ── Data ─────────────────────────────────────────────────────────────────────

BR_MALE = [
    "João", "Pedro", "Lucas", "Gabriel", "Matheus", "Rafael", "Gustavo",
    "Felipe", "Marcos", "Paulo", "Carlos", "Eduardo", "Ricardo", "Fernando",
    "Alexandre", "Roberto", "Rodrigo", "Diego", "Daniel", "Thiago",
    "Leonardo", "Vinicius", "Henrique", "Guilherme", "André", "Bruno",
    "Caio", "Cauã", "Davi", "Enzo", "Fábio", "Giovani", "Hugo", "Igor",
    "Ivan", "Jackson", "Kaio", "Leandro", "Luís", "Marcelo", "Nathan",
    "Nicolás", "Otávio", "Patrick", "Renan", "Samuel", "Tiago", "Victor",
    "Wesley", "Yuri", "Alan", "Breno", "Douglas", "Edson", "Fabrício",
]

BR_FEMALE = [
    "Ana", "Maria", "Larissa", "Amanda", "Fernanda", "Juliana", "Camila",
    "Beatriz", "Bruna", "Mariana", "Paula", "Carolina", "Gabriela",
    "Letícia", "Raquel", "Sandra", "Vanessa", "Patrícia", "Cristina",
    "Aline", "Alice", "Bianca", "Clara", "Daniela", "Elisa", "Flávia",
    "Gisele", "Helena", "Isabela", "Jéssica", "Kelly", "Laura", "Luísa",
    "Marina", "Natália", "Olivia", "Priscila", "Rebeca", "Sabrina",
    "Tatiana", "Valéria", "Viviane", "Yasmin", "Zoe", "Adriana", "Bárbara",
    "Cecília", "Débora", "Eliane", "Franciele",
]

BR_SURNAMES = [
    "Silva", "Santos", "Oliveira", "Souza", "Rodrigues", "Ferreira",
    "Alves", "Pereira", "Lima", "Gomes", "Costa", "Ribeiro", "Martins",
    "Carvalho", "Almeida", "Lopes", "Sousa", "Fernandes", "Vieira",
    "Barbosa", "Rocha", "Dias", "Monteiro", "Cardoso", "Reis",
    "Nascimento", "Moraes", "Correia", "Melo", "Teixeira", "Nunes",
    "Freitas", "Castro", "Campos", "Ramos", "Azevedo", "Braga",
    "Fonseca", "Cunha", "Moreira", "Macedo", "Pinto", "Xavier",
    "Andrade", "Borges", "Araújo", "Pinheiro", "Duarte", "Cavalcante",
    "Mesquita",
]

BR_STATES = [
    {"name": "São Paulo",      "abbr": "SP", "ddd": ["11","12","15","16","17","19"], "cities": ["São Paulo","Campinas","Santos","Guarulhos","Ribeirão Preto","São José dos Campos"]},
    {"name": "Rio de Janeiro", "abbr": "RJ", "ddd": ["21","22","24"], "cities": ["Rio de Janeiro","Niterói","Petrópolis","Volta Redonda","Macaé"]},
    {"name": "Minas Gerais",   "abbr": "MG", "ddd": ["31","32","33","34","35"], "cities": ["Belo Horizonte","Uberlândia","Contagem","Juiz de Fora","Montes Claros"]},
    {"name": "Rio Grande do Sul", "abbr": "RS", "ddd": ["51","53","54","55"], "cities": ["Porto Alegre","Caxias do Sul","Pelotas","Santa Maria","Novo Hamburgo"]},
    {"name": "Paraná",         "abbr": "PR", "ddd": ["41","42","43","44","45"], "cities": ["Curitiba","Londrina","Maringá","Ponta Grossa","Cascavel"]},
    {"name": "Bahia",          "abbr": "BA", "ddd": ["71","73","74","75","77"], "cities": ["Salvador","Feira de Santana","Vitória da Conquista","Ilhéus","Juazeiro"]},
    {"name": "Santa Catarina", "abbr": "SC", "ddd": ["47","48","49"], "cities": ["Florianópolis","Joinville","Blumenau","Chapecó","Criciúma"]},
    {"name": "Goiás",          "abbr": "GO", "ddd": ["62","64"], "cities": ["Goiânia","Aparecida de Goiânia","Anápolis","Rio Verde"]},
    {"name": "Pernambuco",     "abbr": "PE", "ddd": ["81","87"], "cities": ["Recife","Caruaru","Petrolina","Olinda","Paulista"]},
    {"name": "Ceará",          "abbr": "CE", "ddd": ["85","88"], "cities": ["Fortaleza","Caucaia","Juazeiro do Norte","Sobral","Maracanaú"]},
    {"name": "Pará",           "abbr": "PA", "ddd": ["91","93","94"], "cities": ["Belém","Santarém","Ananindeua","Marabá"]},
    {"name": "Amazonas",       "abbr": "AM", "ddd": ["92","97"], "cities": ["Manaus","Parintins","Itacoatiara"]},
    {"name": "Espírito Santo", "abbr": "ES", "ddd": ["27","28"], "cities": ["Vitória","Serra","Cariacica","Cachoeiro de Itapemirim"]},
    {"name": "Mato Grosso",    "abbr": "MT", "ddd": ["65","66"], "cities": ["Cuiabá","Várzea Grande","Rondonópolis"]},
    {"name": "Mato Grosso do Sul","abbr":"MS","ddd": ["67"], "cities": ["Campo Grande","Dourados","Três Lagoas"]},
    {"name": "Rio Grande do Norte","abbr":"RN","ddd":["84"],"cities":["Natal","Mossoró","Parnamirim"]},
    {"name": "Piauí",          "abbr": "PI", "ddd": ["86","89"], "cities": ["Teresina","Parnaíba","Picos"]},
    {"name": "Alagoas",        "abbr": "AL", "ddd": ["82"], "cities": ["Maceió","Arapiraca","Palmeira dos Índios"]},
    {"name": "Paraíba",        "abbr": "PB", "ddd": ["83"], "cities": ["João Pessoa","Campina Grande","Santa Rita"]},
    {"name": "Sergipe",        "abbr": "SE", "ddd": ["79"], "cities": ["Aracaju","Lagarto","Nossa Senhora do Socorro"]},
    {"name": "Rondônia",       "abbr": "RO", "ddd": ["69"], "cities": ["Porto Velho","Ji-Paraná","Ariquemes"]},
    {"name": "Tocantins",      "abbr": "TO", "ddd": ["63"], "cities": ["Palmas","Araguaína","Gurupi"]},
    {"name": "Maranhão",       "abbr": "MA", "ddd": ["98","99"], "cities": ["São Luís","Imperatriz","Timon"]},
    {"name": "Acre",           "abbr": "AC", "ddd": ["68"], "cities": ["Rio Branco","Cruzeiro do Sul"]},
    {"name": "Amapá",          "abbr": "AP", "ddd": ["96"], "cities": ["Macapá","Santana"]},
    {"name": "Roraima",        "abbr": "RR", "ddd": ["95"], "cities": ["Boa Vista","Rorainópolis"]},
    {"name": "Distrito Federal","abbr":"DF", "ddd": ["61"], "cities": ["Brasília","Taguatinga","Ceilândia"]},
]

STREET_PREFIXES = ["Rua", "Avenida", "Travessa", "Alameda", "Praça", "Estrada", "Via", "Largo"]
STREET_NAMES = [
    "das Flores","das Palmeiras","do Cruzeiro","da Liberdade","da Paz",
    "do Comércio","dos Bandeirantes","da República","das Acácias","do Carmo",
    "Barão de Itapura","Dom Pedro I","Santos Dumont","Tiradentes","Sete de Setembro",
    "Marechal Deodoro","Pedro Álvares Cabral","Duque de Caxias","Getúlio Vargas",
    "Presidente Kennedy","das Hortênsias","das Magnólias","dos Cravos","das Rosas",
    "dos Girassóis","da Saudade","da Esperança","do Progresso","da Indústria","do Trabalho",
]
NEIGHBORHOODS = [
    "Centro","Jardim Paulista","Vila Nova","Bela Vista","Jardim América","Moema",
    "Pinheiros","Lapa","Santana","Vila Mariana","Tijuca","Botafogo","Ipanema",
    "Leblon","Copacabana","Barra da Tijuca","Savassi","Funcionários","São Lucas",
    "Buritis","Moinhos de Vento","Boa Viagem","Casa Forte","Miramar","Aldeota",
]
RELIGIONS = ["Católico","Evangélico","Espírita","Sem religião","Budista","Umbandista","Agnóstico","Ateu","Judaico","Islâmico","Adventista"]
COLORS = ["Azul","Verde","Vermelho","Roxo","Laranja","Amarelo","Rosa","Preto","Branco","Ciano","Turquesa","Dourado"]
EMAIL_DOMAINS_BR = ["gmail.com","yahoo.com.br","hotmail.com","outlook.com.br","icloud.com","protonmail.com","bol.com.br","uol.com.br"]
BLOOD_TYPES = ["O+","A+","B+","AB+","O-","A-","B-","AB-"]
BLOOD_WEIGHTS = [38, 34, 9, 3, 7, 6, 2, 1]

ZODIAC = [
    ("Capricórnio",(12,22),(1,19)),("Aquário",(1,20),(2,18)),("Peixes",(2,19),(3,20)),
    ("Áries",(3,21),(4,19)),("Touro",(4,20),(5,20)),("Gêmeos",(5,21),(6,20)),
    ("Câncer",(6,21),(7,22)),("Leão",(7,23),(8,22)),("Virgem",(8,23),(9,22)),
    ("Libra",(9,23),(10,22)),("Escorpião",(10,23),(11,21)),("Sagitário",(11,22),(12,21)),
]

INTL = {
    "US": {"name":"United States","flag":"🇺🇸","nationality":"American",
           "male":["James","John","Robert","Michael","William","David","Richard","Joseph","Thomas","Charles","Daniel","Matthew","Anthony","Mark","Steven"],
           "female":["Mary","Patricia","Jennifer","Linda","Barbara","Elizabeth","Susan","Jessica","Sarah","Karen","Lisa","Nancy","Betty","Margaret","Sandra"],
           "surnames":["Smith","Johnson","Williams","Brown","Jones","Garcia","Miller","Davis","Wilson","Anderson","Taylor","Thomas","Jackson","White","Harris"],
           "cities":["New York","Los Angeles","Chicago","Houston","Phoenix","Philadelphia","San Antonio","San Diego","Dallas","San Jose"],
           "phone_fmt":"+1 ({ddd}) {p3}-{p4}","id_type":"SSN","id_fmt":"XXX-XX-XXXX","email_domains":["gmail.com","yahoo.com","outlook.com","icloud.com","protonmail.com"]},
    "GB": {"name":"United Kingdom","flag":"🇬🇧","nationality":"British",
           "male":["Oliver","Harry","George","Noah","Jack","Charlie","Jacob","Alfie","Freddie","Oscar","Leo","Arthur","Muhammad","Ethan","Archie"],
           "female":["Olivia","Amelia","Isla","Ava","Mia","Isabella","Sophia","Grace","Lily","Freya","Emily","Ella","Evie","Charlotte","Poppy"],
           "surnames":["Smith","Jones","Williams","Taylor","Brown","Davies","Evans","Wilson","Thomas","Roberts","Johnson","Lewis","Walker","Robinson","White"],
           "cities":["London","Birmingham","Manchester","Leeds","Sheffield","Liverpool","Bristol","Newcastle","Nottingham","Leicester"],
           "phone_fmt":"+44 7{p3} {p6}","id_type":"NI","id_fmt":"AA 99 99 99 A","email_domains":["gmail.com","yahoo.co.uk","hotmail.co.uk","outlook.com","protonmail.com"]},
    "DE": {"name":"Germany","flag":"🇩🇪","nationality":"German",
           "male":["Luca","Leon","Finn","Noah","Elias","Jonas","Luis","Paul","Felix","Maximilian","Ben","Tim","Jan","Philipp","Nico"],
           "female":["Mia","Emma","Hannah","Lea","Lena","Anna","Laura","Leonie","Lisa","Marie","Sara","Sophie","Clara","Julia","Lara"],
           "surnames":["Müller","Schmidt","Schneider","Fischer","Weber","Meyer","Wagner","Becker","Schulz","Hoffmann","Schäfer","Koch","Bauer","Richter","Klein"],
           "cities":["Berlin","Hamburg","Munich","Cologne","Frankfurt","Stuttgart","Düsseldorf","Leipzig","Dortmund","Essen"],
           "phone_fmt":"+49 {ddd} {p8}","id_type":"Personalausweis","id_fmt":"L{p9}","email_domains":["gmail.com","web.de","gmx.de","outlook.de","protonmail.com"]},
    "FR": {"name":"France","flag":"🇫🇷","nationality":"French",
           "male":["Gabriel","Raphaël","Léo","Louis","Lucas","Arthur","Hugo","Tom","Théo","Nathan","Ethan","Mathis","Enzo","Axel","Clément"],
           "female":["Emma","Léa","Manon","Inès","Camille","Jade","Louise","Alice","Anaïs","Chloé","Lucie","Eva","Mathilde","Zoe","Lola"],
           "surnames":["Martin","Bernard","Dubois","Thomas","Robert","Richard","Petit","Durand","Leroy","Moreau","Simon","Laurent","Lefebvre","Michel","Garcia"],
           "cities":["Paris","Marseille","Lyon","Toulouse","Nice","Nantes","Strasbourg","Montpellier","Bordeaux","Lille"],
           "phone_fmt":"+33 {p2} {p2} {p2} {p2} {p2}","id_type":"CNI","id_fmt":"XXXXXX{p9}","email_domains":["gmail.com","orange.fr","hotmail.fr","yahoo.fr","protonmail.com"]},
    "ES": {"name":"Spain","flag":"🇪🇸","nationality":"Spanish",
           "male":["Alejandro","Pablo","Miguel","Diego","Carlos","Álvaro","David","Daniel","Adrián","Jorge","Sergio","Javier","Marcos","Víctor","Rubén"],
           "female":["Lucía","María","Paula","Sara","Laura","Marta","Ana","Sofía","Elena","Isabel","Natalia","Carmen","Claudia","Cristina","Raquel"],
           "surnames":["García","Martínez","López","Sánchez","González","Pérez","Rodríguez","Fernández","Moreno","Jiménez","Romero","Álvarez","Torres","Navarro","Domínguez"],
           "cities":["Madrid","Barcelona","Valencia","Seville","Zaragoza","Málaga","Murcia","Palma","Las Palmas","Bilbao"],
           "phone_fmt":"+34 {p3} {p3} {p3}","id_type":"DNI","id_fmt":"{p8}X","email_domains":["gmail.com","hotmail.com","yahoo.es","outlook.es","protonmail.com"]},
    "AR": {"name":"Argentina","flag":"🇦🇷","nationality":"Argentine",
           "male":["Mateo","Santiago","Benjamín","Bautista","Thiago","Valentín","Facundo","Ignacio","Agustín","Nicolás","Tomás","Ezequiel","Maximiliano","Rodrigo","Federico"],
           "female":["Valentina","Martina","Isabella","Camila","Victoria","Florencia","Lucía","Sofía","Abril","Milagros","Antonella","Agustina","Jimena","Brenda","Natalia"],
           "surnames":["González","Rodríguez","Gómez","Fernández","López","Díaz","Martínez","Pérez","García","Sánchez","Romero","Sosa","Torres","Álvarez","Ruiz"],
           "cities":["Buenos Aires","Córdoba","Rosario","Mendoza","Tucumán","La Plata","Mar del Plata","Salta","Santa Fe","San Juan"],
           "phone_fmt":"+54 9 11 {p4}-{p4}","id_type":"DNI","id_fmt":"{p8}","email_domains":["gmail.com","hotmail.com","yahoo.com.ar","outlook.com","protonmail.com"]},
    "MX": {"name":"Mexico","flag":"🇲🇽","nationality":"Mexican",
           "male":["José","Juan","Miguel","Francisco","Carlos","Jorge","Luis","Antonio","Jesús","Alejandro","Roberto","Mario","Ricardo","Eduardo","Fernando"],
           "female":["María","Ana","Laura","Sofía","Valentina","Fernanda","Paulina","Daniela","Alejandra","Isabella","Camila","Valeria","Mariana","Gabriela","Andrea"],
           "surnames":["García","Martínez","López","González","Rodríguez","Hernández","Pérez","Sánchez","Ramírez","Torres","Flores","Rivera","Gómez","Díaz","Reyes"],
           "cities":["Ciudad de México","Guadalajara","Monterrey","Puebla","Tijuana","León","Juárez","Mérida","Zapopan","Querétaro"],
           "phone_fmt":"+52 1 {p3} {p3} {p4}","id_type":"CURP","id_fmt":"XXXX{p6}XXXXX{p2}","email_domains":["gmail.com","hotmail.com","yahoo.com.mx","outlook.com","protonmail.com"]},
    "PT": {"name":"Portugal","flag":"🇵🇹","nationality":"Portuguese",
           "male":["João","Diogo","Rodrigo","Tiago","Guilherme","Afonso","Francisco","Tomás","Gonçalo","André","Miguel","Ricardo","Pedro","Rui","Nuno"],
           "female":["Ana","Maria","Beatriz","Inês","Mariana","Leonor","Sofia","Carolina","Marta","Sara","Catarina","Francisca","Teresa","Filipa","Rita"],
           "surnames":["Silva","Santos","Ferreira","Pereira","Oliveira","Costa","Rodrigues","Martins","Jesus","Sousa","Fernandes","Gonçalves","Gomes","Lopes","Marques"],
           "cities":["Lisboa","Porto","Braga","Coimbra","Aveiro","Setúbal","Funchal","Évora","Faro","Guimarães"],
           "phone_fmt":"+351 9{p2} {p3} {p4}","id_type":"CC","id_fmt":"{p8} {p1} ZZ{p1}","email_domains":["gmail.com","hotmail.com","sapo.pt","outlook.pt","protonmail.com"]},
    "CO": {"name":"Colombia","flag":"🇨🇴","nationality":"Colombian",
           "male":["Santiago","Sebastián","Mateo","Samuel","Alejandro","Juan","Diego","David","Felipe","Nicolás","Andrés","Camilo","Julián","Tomás","Esteban"],
           "female":["Valentina","Mariana","Isabella","Daniela","Camila","Sara","Natalia","Juliana","Sofía","Alejandra","Gabriela","Manuela","Ana","Laura","Paula"],
           "surnames":["García","Rodríguez","González","Hernández","López","Martínez","Pérez","Torres","Sánchez","Ramírez","Castro","Vargas","Gómez","Díaz","Morales"],
           "cities":["Bogotá","Medellín","Cali","Barranquilla","Cartagena","Cúcuta","Bucaramanga","Pereira","Santa Marta","Ibagué"],
           "phone_fmt":"+57 3{p2} {p3}{p4}","id_type":"CC","id_fmt":"{p10}","email_domains":["gmail.com","hotmail.com","yahoo.com.co","outlook.com","protonmail.com"]},
    "AU": {"name":"Australia","flag":"🇦🇺","nationality":"Australian",
           "male":["Oliver","William","Jack","Noah","Thomas","Liam","James","Ethan","Lucas","Mason","Elijah","Alexander","Benjamin","Henry","Daniel"],
           "female":["Olivia","Charlotte","Ava","Amelia","Isla","Mia","Grace","Zoe","Emily","Sophie","Lily","Ruby","Chloe","Isabella","Ella"],
           "surnames":["Smith","Jones","Williams","Brown","Wilson","Taylor","Johnson","White","Martin","Anderson","Thompson","Thomas","Walker","Harris","Robinson"],
           "cities":["Sydney","Melbourne","Brisbane","Perth","Adelaide","Gold Coast","Canberra","Newcastle","Wollongong","Logan"],
           "phone_fmt":"+61 4{p2} {p3} {p3}","id_type":"Medicare","id_fmt":"{p4} {p5} {p1}","email_domains":["gmail.com","hotmail.com","yahoo.com.au","outlook.com","protonmail.com"]},
    "CA": {"name":"Canada","flag":"🇨🇦","nationality":"Canadian",
           "male":["Liam","Noah","Oliver","William","Benjamin","Lucas","Henry","Owen","Ethan","Jack","Logan","Mason","Alexander","Elijah","James"],
           "female":["Olivia","Emma","Charlotte","Amelia","Sophia","Isabella","Ava","Mia","Evelyn","Abigail","Luna","Harper","Camila","Ella","Riley"],
           "surnames":["Smith","Brown","Tremblay","Martin","Roy","Wilson","MacDonald","Gagnon","Johnson","Jones","Cote","Taylor","Bouchard","Anderson","Thomas"],
           "cities":["Toronto","Montreal","Vancouver","Calgary","Edmonton","Ottawa","Winnipeg","Quebec City","Hamilton","Kitchener"],
           "phone_fmt":"+1 ({ddd}) {p3}-{p4}","id_type":"SIN","id_fmt":"{p3} {p3} {p3}","email_domains":["gmail.com","hotmail.com","yahoo.ca","outlook.com","protonmail.com"]},
    "IT": {"name":"Italy","flag":"🇮🇹","nationality":"Italian",
           "male":["Leonardo","Francesco","Lorenzo","Alessandro","Matteo","Andrea","Luca","Davide","Marco","Federico","Simone","Gabriele","Riccardo","Emanuele","Nicola"],
           "female":["Sofia","Aurora","Giulia","Alice","Ginevra","Emma","Sara","Martina","Chiara","Matilde","Alessia","Beatrice","Gaia","Elena","Valentina"],
           "surnames":["Rossi","Russo","Ferrari","Esposito","Bianchi","Romano","Colombo","Ricci","Marino","Greco","Bruno","Gallo","Conti","De Luca","Mancini"],
           "cities":["Roma","Milano","Napoli","Torino","Palermo","Genova","Bologna","Firenze","Bari","Catania"],
           "phone_fmt":"+39 3{p2} {p7}","id_type":"CF","id_fmt":"XXXXXX{p2}X{p2}X{p3}X","email_domains":["gmail.com","hotmail.it","yahoo.it","outlook.it","protonmail.com"]},
    "JP": {"name":"Japan","flag":"🇯🇵","nationality":"Japanese",
           "male":["Haruto","Yuto","Sota","Yuki","Hayato","Ryuto","Takumi","Kaito","Ren","Hiroto","Taisho","Riku","Shota","Daiki","Kota"],
           "female":["Yui","Yuna","Hina","Riko","Honoka","Hana","Miyu","Mio","Sakura","Rin","Aoi","Sana","Koharu","Nana","Yuna"],
           "surnames":["Sato","Suzuki","Takahashi","Tanaka","Watanabe","Ito","Yamamoto","Nakamura","Kobayashi","Kato","Yoshida","Yamada","Sasaki","Yamaguchi","Matsumoto"],
           "cities":["Tokyo","Yokohama","Osaka","Nagoya","Sapporo","Fukuoka","Kobe","Kawasaki","Kyoto","Saitama"],
           "phone_fmt":"+81 9{p1}-{p4}-{p4}","id_type":"My Number","id_fmt":"{p4} {p4} {p4}","email_domains":["gmail.com","yahoo.co.jp","hotmail.com","outlook.jp","protonmail.com"]},
}

# ── Helpers ───────────────────────────────────────────────────────────────────

def _rnd_digits(n: int) -> str:
    return "".join(str(random.randint(0, 9)) for _ in range(n))

def _pick_weighted(items, weights):
    total = sum(weights)
    r = random.uniform(0, total)
    acc = 0
    for item, w in zip(items, weights):
        acc += w
        if r <= acc:
            return item
    return items[-1]

def _normalize(s: str) -> str:
    import unicodedata
    return unicodedata.normalize("NFD", s).encode("ascii", "ignore").decode().lower()

def _generate_cpf() -> str:
    while True:
        d = [random.randint(0, 9) for _ in range(9)]
        if len(set(d)) == 1:
            continue
        s1 = sum(v * (10 - i) for i, v in enumerate(d)) % 11
        c1 = 0 if s1 < 2 else 11 - s1
        s2 = sum(v * (11 - i) for i, v in enumerate(d + [c1])) % 11
        c2 = 0 if s2 < 2 else 11 - s2
        raw = "".join(map(str, d + [c1, c2]))
        return f"{raw[:3]}.{raw[3:6]}.{raw[6:9]}-{raw[9:]}"

def _generate_rg() -> str:
    d = [random.randint(0, 9) for _ in range(8)]
    r = sum(v * (9 - i) for i, v in enumerate(d)) % 11
    check = "X" if r == 10 else str(r)
    raw = "".join(map(str, d))
    return f"{raw[:2]}.{raw[2:5]}.{raw[5:8]}-{check}"

def _get_zodiac(month: int, day: int) -> str:
    for name, start, end in ZODIAC:
        sm, sd = start; em, ed = end
        if (month == sm and day >= sd) or (month == em and day <= ed):
            return name
        if sm > em:
            if (month == sm and day >= sd) or (month < em) or (month == em and day <= ed):
                return name
    return "Capricórnio"

def _generate_birth_date(min_age: int, max_age: int) -> date:
    today = date.today()
    latest = today.replace(year=today.year - min_age)
    earliest = today.replace(year=today.year - max_age)
    delta = (latest - earliest).days
    return earliest + timedelta(days=random.randint(0, delta))

def _age(bdate: date) -> int:
    today = date.today()
    return today.year - bdate.year - ((today.month, today.day) < (bdate.month, bdate.day))

def _generate_password(length: int = 16) -> str:
    chars = string.ascii_uppercase + string.ascii_lowercase + string.digits + "!@#$%&*"
    while True:
        pwd = [
            random.choice(string.ascii_uppercase),
            random.choice(string.ascii_lowercase),
            random.choice(string.digits),
            random.choice("!@#$%&*"),
        ] + [random.choice(chars) for _ in range(length - 4)]
        random.shuffle(pwd)
        return "".join(pwd)

def _username(first: str, last: str) -> str:
    fn = _normalize(first.split()[0])
    ln = _normalize(last.split()[0])
    variants = [
        f"{fn}{random.randint(10, 9999)}",
        f"{fn}.{ln[:5]}",
        f"{fn[0]}{ln}{random.randint(10, 99)}",
        f"{fn}_{ln[:4]}",
        f"{ln}{fn[:3]}{random.randint(1, 999)}",
    ]
    return random.choice(variants)

def _nickname(first: str) -> str:
    fn = _normalize(first.split()[0])
    leet = fn.replace("a","4").replace("e","3").replace("i","1").replace("o","0").replace("s","5")
    suffixes = ["_br","_gg","_hax","x_","_99","1337","_sec","_pen","_pro"]
    return leet + random.choice(suffixes)

def _intl_phone(country_data: dict) -> str:
    fmt = country_data["phone_fmt"]
    out = fmt
    for placeholder, n in [("{p1}",1),("{p2}",2),("{p3}",3),("{p4}",4),("{p6}",6),("{p7}",7),("{p8}",8),("{p9}",9),("{p10}",10)]:
        while placeholder in out:
            out = out.replace(placeholder, _rnd_digits(n), 1)
    out = out.replace("{ddd}", _rnd_digits(3))
    return out

def _intl_id(country_data: dict) -> str:
    fmt = country_data.get("id_fmt", "XXXXXXXXX")
    out = fmt
    for placeholder, n in [("{p1}",1),("{p2}",2),("{p3}",3),("{p4}",4),("{p5}",5),("{p6}",6),("{p7}",7),("{p8}",8),("{p9}",9),("{p10}",10)]:
        while placeholder in out:
            out = out.replace(placeholder, _rnd_digits(n), 1)
    # Replace remaining X with digits, A with letters
    result = []
    for c in out:
        if c == "X":
            result.append(_rnd_digits(1))
        elif c == "A":
            result.append(random.choice(string.ascii_uppercase))
        else:
            result.append(c)
    return "".join(result)

# ── Generators ────────────────────────────────────────────────────────────────

def _build_br(sex: str, min_age: int, max_age: int) -> dict:
    actual_sex = random.choice(["M", "F"]) if sex == "random" else sex
    first = random.choice(BR_MALE if actual_sex == "M" else BR_FEMALE)
    last1 = random.choice(BR_SURNAMES)
    last2 = random.choice(BR_SURNAMES)
    while last2 == last1:
        last2 = random.choice(BR_SURNAMES)
    full_name = f"{first} {last1} {last2}"
    last = f"{last1} {last2}"

    bdate = _generate_birth_date(min_age, max_age)
    age = _age(bdate)
    zodiac = _get_zodiac(bdate.month, bdate.day)
    state = random.choice(BR_STATES)
    city = random.choice(state["cities"])
    ddd = random.choice(state["ddd"])

    cep_digits = _rnd_digits(8)
    cep = f"{cep_digits[:5]}-{cep_digits[5:]}"
    street = f"{random.choice(STREET_PREFIXES)} {random.choice(STREET_NAMES)}, {random.randint(1, 9999)} - {random.choice(NEIGHBORHOODS)}"

    uname = _username(first, last1)
    email_domain = random.choice(EMAIL_DOMAINS_BR)
    email = f"{_normalize(first)}.{_normalize(last1)}{random.randint(10,99)}@{email_domain}"
    email2 = f"{uname}@{random.choice(EMAIL_DOMAINS_BR)}"

    phone = f"({ddd}) {random.randint(2000,9999)}-{random.randint(1000,9999)}"
    mobile_dd = _rnd_digits(4)
    mobile = f"({ddd}) 9 {mobile_dd[:4]}-{mobile_dd}"

    blood = _pick_weighted(BLOOD_TYPES, BLOOD_WEIGHTS)
    height = f"{random.randint(155, 195) / 100:.2f}m"
    weight = f"{random.randint(55, 105)}kg"

    father_first = random.choice(BR_MALE)
    mother_first = random.choice(BR_FEMALE)

    return {
        "sex": actual_sex,
        "firstName": first, "lastName": last, "fullName": full_name,
        "username": uname, "nickname": _nickname(first),
        "birthDate": bdate.isoformat(), "age": age, "zodiac": zodiac,
        "country": "BR", "countryName": "Brasil",
        "nationality": "Brasileiro" if actual_sex == "M" else "Brasileira",
        "state": state["name"], "stateAbbr": state["abbr"],
        "city": city, "zipCode": cep, "address": street,
        "cpf": _generate_cpf(), "rg": _generate_rg(),
        "idType": "CPF", "idNumber": "",
        "email": email, "email2": email2,
        "phone": phone, "mobile": mobile,
        "height": height, "weight": weight, "bloodType": blood,
        "religion": random.choice(RELIGIONS),
        "favoriteColor": random.choice(COLORS),
        "password": _generate_password(),
        "fatherName": f"{father_first} {last1}",
        "motherName": f"{mother_first} {random.choice(BR_SURNAMES)}",
    }

def _build_intl(country_code: str, sex: str, min_age: int, max_age: int) -> dict:
    cd = INTL.get(country_code, INTL["US"])
    actual_sex = random.choice(["M", "F"]) if sex == "random" else sex
    first = random.choice(cd["male"] if actual_sex == "M" else cd["female"])
    last = random.choice(cd["surnames"])
    full_name = f"{first} {last}"

    bdate = _generate_birth_date(min_age, max_age)
    age = _age(bdate)

    uname = _username(first, last)
    email_domain = random.choice(cd["email_domains"])
    email = f"{_normalize(first)}.{_normalize(last)}{random.randint(10,99)}@{email_domain}"
    email2 = f"{uname}@{random.choice(cd['email_domains'])}"

    blood = _pick_weighted(BLOOD_TYPES, BLOOD_WEIGHTS)
    height = f"{random.randint(155, 195) / 100:.2f}m"
    weight = f"{random.randint(55, 105)}kg"

    father_first = random.choice(cd["male"])
    mother_first = random.choice(cd["female"])

    return {
        "sex": actual_sex,
        "firstName": first, "lastName": last, "fullName": full_name,
        "username": uname, "nickname": _nickname(first),
        "birthDate": bdate.isoformat(), "age": age,
        "zodiac": _get_zodiac(bdate.month, bdate.day),
        "country": country_code, "countryName": cd["name"],
        "nationality": cd["nationality"],
        "state": "", "stateAbbr": "",
        "city": random.choice(cd["cities"]), "zipCode": _rnd_digits(6), "address": "",
        "cpf": "", "rg": "",
        "idType": cd["id_type"], "idNumber": _intl_id(cd),
        "email": email, "email2": email2,
        "phone": _intl_phone(cd), "mobile": _intl_phone(cd),
        "height": height, "weight": weight, "bloodType": blood,
        "religion": random.choice(RELIGIONS),
        "favoriteColor": random.choice(COLORS),
        "password": _generate_password(),
        "fatherName": f"{father_first} {last}",
        "motherName": f"{mother_first} {last}",
    }

# ── Public API ────────────────────────────────────────────────────────────────

SUPPORTED_COUNTRIES = ["BR"] + list(INTL.keys())

def generate_personas(
    country: str = "BR",
    sex: Literal["M", "F", "random"] = "random",
    min_age: int = 18,
    max_age: int = 45,
    qty: int = 1,
) -> list[dict]:
    if country not in SUPPORTED_COUNTRIES:
        raise ValueError(f"Unsupported country: {country}")
    min_age = max(16, min_age)
    max_age = min(100, max_age)
    if min_age > max_age:
        raise ValueError("min_age must be <= max_age")
    qty = max(1, min(100, qty))

    results = []
    for i in range(qty):
        if country == "BR":
            p = _build_br(sex, min_age, max_age)
        else:
            p = _build_intl(country, sex, min_age, max_age)
        p["id"] = f"persona_{i+1:03d}_{_rnd_digits(6)}"
        p["generatedAt"] = date.today().isoformat()
        results.append(p)
    return results
