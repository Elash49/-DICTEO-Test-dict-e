// Lecture de la dictée : transforme le texte de l'iPhone en lignes de commande.
//   lireDictee("09 30 quantité six")
//   -> [{ reference: "0930", quantite: 6, entendu: "09 30", alertes: [] }]
//
// Principe : en cas de doute, on garde la ligne et on ajoute une alerte. On ne devine jamais en silence.
(function (racine) {
  "use strict";

  const ALERTES = {
    REFERENCE: "reference-incomplete",  // pas exactement 4 chiffres : bloquant
    QUANTITE: "quantite-manquante",     // pas de quantité utilisable : bloquant
    VERIFIER: "a-verifier",             // lecture probable, à relire
    DOUBLON: "doublon"                  // référence déjà présente dans la commande
  };

  const PETITS = {
    zero: 0, un: 1, une: 1, deux: 2, trois: 3, quatre: 4, cinq: 5, six: 6, sept: 7, huit: 8, neuf: 9,
    dix: 10, onze: 11, douze: 12, treize: 13, quatorze: 14, quinze: 15, seize: 16
  };
  const DIZAINES = { vingt: 20, trente: 30, quarante: 40, cinquante: 50, soixante: 60 };
  const MOTS_QUANTITE = new Set(["quantite", "quantites", "qte", "fois", "x"]);
  const MOTS_REFERENCE = new Set(["reference", "references", "ref"]);
  const MOTS_IGNORES = new Set(["et", "euh", "alors", "donc", "puis", "ensuite", "la", "le", "les", "n", "numero"]);

  // --- 1. Nombres écrits en lettres -------------------------------------------------

  // Chaque fonction lit à partir de la position i et rend [valeur, position suivante], ou null.
  function moinsDeCent(mots, i) {
    const mot = mots[i];
    let base, max, j = i + 1;
    if (mot === "quatre" && /^vingts?$/.test(mots[j] || "")) { base = 80; max = 19; j++; }
    else if (mot in DIZAINES) { base = DIZAINES[mot]; max = base === 60 ? 19 : 9; }
    else if (mot === "dix" && PETITS[mots[j]] >= 7 && PETITS[mots[j]] <= 9) return [10 + PETITS[mots[j]], j + 1];
    else if (mot in PETITS) return [PETITS[mot], j];
    else return null;

    // « vingt et un », « soixante et onze »
    const k = mots[j] === "et" && ["un", "une", "onze"].includes(mots[j + 1]) ? j + 1 : j;
    const suite = mots[k] in PETITS ? moinsDeCent(mots, k) : null;
    return suite && suite[0] >= 1 && suite[0] <= max ? [base + suite[0], suite[1]] : [base, j];
  }

  function moinsDeMille(mots, i) {
    let centaines, j;
    if (mots[i] === "cent") { centaines = 1; j = i + 1; }
    else if (PETITS[mots[i]] >= 2 && PETITS[mots[i]] <= 9 && /^cents?$/.test(mots[i + 1] || "")) {
      centaines = PETITS[mots[i]]; j = i + 2;
    } else return moinsDeCent(mots, i);
    const suite = moinsDeCent(mots, j);
    return suite && suite[0] > 0 ? [centaines * 100 + suite[0], suite[1]] : [centaines * 100, j];
  }

  function nombreEnLettres(mots, i) {
    let milliers = 1, j = i;
    if (mots[i] !== "mille") {
      const debut = moinsDeMille(mots, i);
      if (!debut || mots[debut[1]] !== "mille" || debut[0] < 2) return debut;
      [milliers, j] = debut;
    }
    const suite = moinsDeMille(mots, j + 1);
    return suite && suite[0] > 0 ? [milliers * 1000 + suite[0], suite[1]] : [milliers * 1000, j + 1];
  }

  // --- 2. Découpage du texte en groupes séparés par « quantité » ou « référence » ----

  function decouper(texte) {
    const mots = texte.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "")
      .match(/\d+(?:[\/:h]\d+)+|\d+|[a-z]+|\n/g) || [];
    const groupes = [{ ouvre: "debut", nombres: [] }];
    let inconnus = [];
    const groupe = () => groupes[groupes.length - 1];
    const doute = () => {
      const d = inconnus.length ? `Mot non compris : « ${inconnus.join(" ")} »` : "";
      inconnus = [];
      return d;
    };
    const fermer = () => {
      const n = groupe().nombres;
      if (n.length && inconnus.length) n[n.length - 1].doute = doute();
      inconnus = [];
    };

    for (let i = 0; i < mots.length;) {
      const mot = mots[i];
      if (mot === "\n") {
        // Touche Entrée (saisie au clavier) : nouvelle ligne, sauf au milieu d'une ligne inachevée.
        if (groupe().nombres.length && !MOTS_QUANTITE.has(mots[i + 1])) {
          fermer();
          groupes.push({ ouvre: "debut", nombres: [] });
        }
        i++;
      } else if (MOTS_QUANTITE.has(mot) || MOTS_REFERENCE.has(mot)) {
        fermer();
        groupes.push({ ouvre: MOTS_QUANTITE.has(mot) ? "quantite" : "reference", nombres: [] });
        i++;
      } else if (/^\d/.test(mot)) {
        // « 30/10/17 » ou « 09h30 » : l'iPhone a cru entendre une date ou une heure.
        const special = /\D/.test(mot);
        groupe().nombres.push({
          chiffres: mot.replace(/\D/g, ""), source: mot, special,
          doute: doute() || (special ? `L'iPhone a compris « ${mot} »` : "")
        });
        i++;
      } else {
        const nombre = nombreEnLettres(mots, i);
        if (nombre) {
          groupe().nombres.push({
            chiffres: String(nombre[0]), source: mots.slice(i, nombre[1]).join(" "), special: false, doute: doute()
          });
          i = nombre[1];
        } else {
          if (!MOTS_IGNORES.has(mot)) inconnus.push(mot);
          i++;
        }
      }
    }
    fermer();
    // « quantité quantité six » : le mot répété ne compte qu'une fois.
    return groupes.filter((g, i) => g.nombres.length || i === groupes.length - 1 || groupes[i + 1].ouvre !== g.ouvre);
  }

  // --- 3. Construction des lignes ----------------------------------------------------

  // « connues » : références en 0 déjà confirmées par Johanna (["0930"]), dites sans leur zéro.
  function lireDictee(texte, connues = []) {
    const connue = fin => /^\d{3}$/.test(fin) && connues.includes(`0${fin}`);
    const lignes = [];
    const groupes = decouper(texte || "");
    let ouverte = null;   // ligne qui attend sa quantité

    const alerter = (ligne, code, message) => ligne.alertes.push({ code, message });
    const coller = nombres => nombres.map(n => n.chiffres).join("");

    function ajouter(nombres, reference) {
      const lue = reference || coller(nombres);
      ouverte = { reference: connue(lue) ? `0${lue}` : lue, quantite: null, entendu: nombres.map(n => n.source).join(" "), alertes: [] };
      nombres.filter(n => n.doute).forEach(n => alerter(ouverte, ALERTES.VERIFIER, n.doute));
      lignes.push(ouverte);
      return ouverte;
    }

    function quantifier(nombre, chiffres) {
      if (!ouverte) ajouter([]);
      const lus = chiffres || nombre.chiffres;
      ouverte.quantite = Number(lus);
      if (nombre.doute) alerter(ouverte, ALERTES.VERIFIER, nombre.doute);
      // Une quantité de 4 chiffres, ou qui commence par 0, ressemble à une référence.
      if (ouverte.quantite > 0 && (lus.length >= 4 || lus[0] === "0")) alerter(ouverte, ALERTES.VERIFIER, "Quantité inhabituelle");
      ouverte = null;
    }

    // Suite de nombres qui commence par une référence. Si « finitParReference », le mot
    // « quantité » vient juste après : la suite doit se terminer par une référence.
    function lireSuite(nombres, finitParReference) {
      if (!nombres.length) return;
      const prevues = [];
      let i = 0, clair = true;
      while (i < nombres.length && clair) {
        const debut = i;
        // « 09306 » : référence et quantité collées (sauf juste avant le mot « quantité »).
        const premier = nombres[i];
        if (/^\d{4}[1-9]\d{0,2}$/.test(premier.chiffres) && !premier.special && !(finitParReference && i === nombres.length - 1)) {
          prevues.push({ debut, collee: premier });
          i++;
          continue;
        }
        while (i < nombres.length && coller(nombres.slice(debut, i)).length < 4) i++;
        const reference = nombres.slice(debut, i);
        clair = coller(reference).length === 4;
        const suivant = nombres[i];
        const estQuantite = suivant && suivant.chiffres.length < 4 && suivant.chiffres[0] !== "0";
        prevues.push({ debut, reference, quantite: estQuantite ? suivant : null });
        if (estQuantite) i++;
      }
      if (finitParReference && prevues[prevues.length - 1].quantite) clair = false;

      // Sans « quantité » à la fin, les lignes claires du début sont gardées ; seul le reste est douteux.
      // Avant « quantité », on ne garde que les lignes collées, les seules bien délimitées.
      let gardees = clair ? prevues.length : prevues.length - 1;
      if (!clair && finitParReference) gardees = prevues.findIndex(p => !p.collee);
      const claires = prevues.slice(0, gardees);
      for (const p of claires) {
        if (p.collee) {
          const ligne = ajouter([p.collee], p.collee.chiffres.slice(0, 4));
          quantifier({ doute: "" }, p.collee.chiffres.slice(4));
          alerter(ligne, ALERTES.VERIFIER, "Référence et quantité étaient collées");
          continue;
        }
        const ligne = ajouter(p.reference);
        if (p.quantite) {
          quantifier(p.quantite);
          alerter(ligne, ALERTES.VERIFIER, "Quantité lue sans le mot « quantité »");
        }
      }
      if (clair) return;
      ajouter(nombres.slice(prevues[gardees].debut));   // longueur anormale : l'alerte est posée à la fin
    }

    groupes.forEach((g, i) => {
      const suivant = groupes[i + 1] ? groupes[i + 1].ouvre : "fin";
      const n = g.nombres;
      if (g.ouvre !== "quantite") {
        ouverte = null;
        lireSuite(n, suivant === "quantite");
        return;
      }
      if (!ouverte) ajouter([]);
      if (!n.length) { ouverte = null; return; }

      // « 509 30 » : la quantité 5 s'est collée au début de 0930. Les 4 derniers chiffres sont la référence.
      const aCheval = n.length === 2 && !n[1].special && n[1].chiffres.length < 3 && /^[1-9]\d{4,6}$/.test(coller(n));
      const seul = (n.length === 1 || aCheval) && !n[0].special ? coller(n) : "";
      const separes = n.length === 2 && n[0].chiffres.length === 1 && n[1].chiffres.length === 3;   // « 5 930 »
      if (suivant === "quantite" && (seul.length > 4 || /^[1-9]\d{3}$/.test(seul))) {
        // « quantité 60930 quantité 3 » : quantité et référence suivante collées.
        // « quantité 5930 quantité 7 » : pareil, avec 0930 dit « neuf cent trente » (essai du 29 décembre).
        // « quantité 12930 » : 12 puis 0930 si cette référence est connue, sinon 1 puis 2930.
        const sansZero = !aCheval && seul.length <= 6 && connue(seul.slice(-3));
        const coupe = sansZero ? seul.length - 3 : Math.max(1, seul.length - 4);
        const entendu = `entendu « ${n.map(x => x.source).join(" ")} »`;
        // « 50930 » : 50 puis « 930 », ou 5 puis « 0930 » ? Impossible à savoir.
        const message = sansZero && coupe > 1 && seul[coupe - 1] === "0"
          ? `Quantité ${seul.slice(0, coupe)} ou ${seul.slice(0, coupe - 1)} ? Chiffres collés, ${entendu}`
          : `Chiffres collés, ${entendu} : vérifie`;
        const precedente = ouverte;
        quantifier(n[0], seul.slice(0, coupe));
        alerter(precedente, ALERTES.VERIFIER, message);
        alerter(ajouter(n, seul.slice(coupe)), ALERTES.VERIFIER, message);
      } else if (suivant === "quantite" && coller(n).length === 4 && !separes) {
        // « 0930 quantité 71 28 quantité 6 » : une quantité a sans doute été oubliée.
        ouverte = null;
        alerter(ajouter(n), ALERTES.VERIFIER, "La quantité précédente semble manquer");
      } else {
        quantifier(n[0]);
        lireSuite(n.slice(1), suivant === "quantite");
      }
    });

    return controler(lignes);
  }

  // Contrôles valables pour tous les magasins.
  function controler(lignes) {
    const vues = new Set();
    for (const ligne of lignes) {
      const complete = /^\d{4}$/.test(ligne.reference);
      if (!complete) ligne.alertes.unshift({ code: ALERTES.REFERENCE, message: "Référence incomplète : il faut 4 chiffres" });
      if (!ligne.quantite) ligne.alertes.push({ code: ALERTES.QUANTITE, message: "Quantité manquante" });
      if (complete && vues.has(ligne.reference)) ligne.alertes.push({ code: ALERTES.DOUBLON, message: "Référence déjà dictée" });
      if (complete) vues.add(ligne.reference);
    }
    return lignes;
  }

  const api = { lireDictee, ALERTES };
  if (typeof module !== "undefined" && module.exports) module.exports = api;   // tests
  else racine.Lecture = api;                                                   // navigateur
})(typeof self !== "undefined" ? self : this);
