"""
Le figure di umani.py: corpo (sesso 0 donna – 1 uomo, età 0–1, altezza, peso), pelle, abiti, capelli, posa e colori.
«tinte»: per ogni atlante, il colore da dare a ciascun abito (None = la texture originale). Più atlanti = più persone
diverse con la stessa geometria. «dettaglio»: quota di triangoli tenuta.
"""
COMPLETO, CAMICIA = "male_elegantsuit01", "male_casualsuit01"
TAILLEUR = "female_elegantsuit01"
GRIGIO, NERO, BLU, MARRONE, SABBIA, OLIVA = "#4b4d52", "#1d1e22", "#232c42", "#4a3829", "#9a8462", "#4d5138"
UOMO = {"sesso": 1.0}
DONNA = {"sesso": 0.0}
FOLLA = 0.1
VICINO = 0.45


def suit(color):
    return {COMPLETO: color}


FIGURE = {
    # ------------------------------------------------ pubblico: tre atlanti per figura
    "p-uomo-1": {**UOMO, "eta": 0.62, "pelle": "middleage_caucasian_male", "abiti": [COMPLETO, "shoes03", "fedora01"], "capelli": "short02", "posa": "piedi", "dettaglio": FOLLA, "tinte": [suit(GRIGIO), suit(MARRONE), suit(NERO)]},
    "p-uomo-2": {**UOMO, "eta": 0.5, "altezza": 0.62, "pelle": "young_caucasian_male2", "abiti": [COMPLETO, "shoes03"], "capelli": "short01", "posa": "applaude", "dettaglio": FOLLA, "tinte": [suit(BLU), suit(SABBIA), suit(GRIGIO)]},
    "p-uomo-3": {**UOMO, "eta": 0.6, "razza": "african", "pelle": "middleage_african_male", "abiti": [COMPLETO, "shoes03", "fedora_cocked"], "capelli": "short04", "posa": "mani giunte", "dettaglio": FOLLA, "tinte": [suit(NERO), suit(OLIVA), suit(BLU)]},
    "p-uomo-4": {**UOMO, "eta": 0.85, "peso": 0.62, "altezza": 0.42, "pelle": "old_caucasian_male", "abiti": [COMPLETO, "shoes03", "fedora01"], "capelli": "short02", "posa": "passo", "dettaglio": FOLLA, "tinte": [suit(MARRONE), suit(GRIGIO), suit(OLIVA)]},
    "p-uomo-5": {**UOMO, "eta": 0.48, "pelle": "young_caucasian_male", "abiti": [CAMICIA, "shoes03"], "capelli": "short01", "posa": "saluta", "dettaglio": FOLLA, "tinte": [{CAMICIA: "#d9d4c6"}, {CAMICIA: "#8d9db0"}, {CAMICIA: "#7a5c46"}]},
    "p-uomo-6": {**UOMO, "eta": 0.5, "razza": "african", "altezza": 0.58, "pelle": "young_african_male", "abiti": [CAMICIA, "shoes03"], "capelli": "short04", "posa": "piedi", "dettaglio": FOLLA, "tinte": [{CAMICIA: "#e3dfd2"}, {CAMICIA: "#6d7a5a"}, {CAMICIA: "#8a3f36"}]},
    "p-donna-1": {**DONNA, "eta": 0.52, "pelle": "young_caucasian_female", "abiti": [TAILLEUR, "shoes03"], "capelli": "short03", "posa": "piedi", "dettaglio": FOLLA, "tinte": [{TAILLEUR: "#8a3440"}, {TAILLEUR: "#3d5a78"}, {TAILLEUR: "#c9b48c"}]},
    "p-donna-2": {**DONNA, "eta": 0.64, "peso": 0.6, "pelle": "middleage_caucasian_female", "abiti": [TAILLEUR, "shoes03"], "capelli": "short03", "posa": "applaude", "dettaglio": FOLLA, "tinte": [{TAILLEUR: "#5c6b4a"}, {TAILLEUR: "#b8a9c2"}, {TAILLEUR: "#31343c"}]},
    "p-donna-3": {**DONNA, "eta": 0.55, "razza": "african", "pelle": "middleage_african_female", "abiti": [TAILLEUR, "shoes03"], "capelli": "short03", "posa": "saluta", "dettaglio": FOLLA, "tinte": [{TAILLEUR: "#c08a3e"}, {TAILLEUR: "#dfe0d8"}, {TAILLEUR: "#5a3a5e"}]},
    "p-donna-4": {**DONNA, "eta": 0.88, "altezza": 0.4, "peso": 0.62, "pelle": "old_caucasian_female", "abiti": [TAILLEUR, "shoes03"], "capelli": "bob02", "posa": "mani giunte", "dettaglio": FOLLA, "tinte": [{TAILLEUR: "#3e4a5e"}, {TAILLEUR: "#6e4a44"}, {TAILLEUR: "#8f8f88"}]},
    # ------------------------------------------------ fotografi
    "fotografo-cinepresa": {**UOMO, "eta": 0.62, "pelle": "middleage_caucasian_male", "abiti": [COMPLETO, "shoes03", "fedora01"], "capelli": "short02", "posa": "cinepresa", "dettaglio": 0.3, "tinte": [suit(GRIGIO)]},
    "fotografo-macchina": {**UOMO, "eta": 0.5, "pelle": "young_caucasian_male2", "abiti": [COMPLETO, "shoes03"], "capelli": "short01", "posa": "macchina", "dettaglio": 0.3, "tinte": [suit(MARRONE)]},
    "fotografa-cinepresa": {**DONNA, "eta": 0.52, "pelle": "young_caucasian_female", "abiti": [TAILLEUR, "shoes03"], "capelli": "bob02", "chioma": "#4a3222", "posa": "cinepresa", "dettaglio": 0.3, "tinte": [{TAILLEUR: "#7b4f63"}]},
    "fotografa-macchina": {**DONNA, "eta": 0.55, "pelle": "middleage_caucasian_female", "abiti": [TAILLEUR, "shoes03"], "capelli": "short03", "posa": "macchina", "dettaglio": 0.3, "tinte": [{TAILLEUR: "#3f4a5c"}]},
    # ------------------------------------------------ corteo
    "agente-pedana-dx": {**UOMO, "eta": 0.54, "altezza": 0.62, "muscoli": 0.6, "pelle": "young_caucasian_male2", "abiti": [COMPLETO, "shoes03"], "capelli": "short01", "posa": "pedana destra", "dettaglio": 0.3, "tinte": [suit(NERO)]},
    "agente-pedana-sx": {**UOMO, "eta": 0.54, "altezza": 0.56, "muscoli": 0.6, "pelle": "middleage_caucasian_male", "abiti": [COMPLETO, "shoes03"], "capelli": "short02", "posa": "pedana sinistra", "dettaglio": 0.3, "tinte": [suit(NERO)]},
    "poliziotto-moto": {**UOMO, "eta": 0.55, "altezza": 0.55, "muscoli": 0.6, "pelle": "middleage_caucasian_male", "abiti": [CAMICIA, "shoes03"], "capelli": "short01", "casco": True, "posa": "in sella", "dettaglio": VICINO, "tinte": [{CAMICIA: "#27324a"}]},
    # occupanti: volti generici, abiti indicativi
    "post-dx": {**UOMO, "eta": 0.58, "altezza": 0.6, "pelle": "young_caucasian_male2", "abiti": [COMPLETO, "shoes03"], "capelli": "short02", "posa": "seduto", "dettaglio": VICINO, "tinte": [suit("#363d4b")], "chioma": "#5a3b24"},
    "post-sx": {**DONNA, "eta": 0.5, "pelle": "young_caucasian_female", "abiti": [TAILLEUR, "shoes03"], "capelli": "bob02", "cappellino": "#d8738f", "posa": "seduta", "dettaglio": VICINO, "tinte": [{TAILLEUR: "#d8738f"}], "chioma": "#24180f"},
    "strap-dx": {**UOMO, "eta": 0.66, "altezza": 0.6, "pelle": "middleage_caucasian_male", "abiti": [COMPLETO, "shoes03"], "capelli": "short02", "posa": "seduto", "dettaglio": VICINO, "tinte": [suit("#2b2c30")], "chioma": "#8d857a"},
    "strap-sx": {**DONNA, "eta": 0.56, "pelle": "middleage_caucasian_female", "abiti": [TAILLEUR, "shoes03"], "capelli": "short03", "posa": "seduta", "dettaglio": VICINO, "tinte": [{TAILLEUR: "#c9b06a"}], "chioma": "#8b6a42"},
    "autista": {**UOMO, "eta": 0.68, "pelle": "middleage_caucasian_male", "abiti": [COMPLETO, "shoes03"], "capelli": "short01", "posa": "guida", "dettaglio": VICINO, "tinte": [suit("#24262b")]},
    "agente": {**UOMO, "eta": 0.62, "altezza": 0.6, "pelle": "young_caucasian_male", "abiti": [COMPLETO, "shoes03"], "capelli": "short02", "posa": "seduto", "dettaglio": VICINO, "tinte": [suit("#2c2e33")]},
}
