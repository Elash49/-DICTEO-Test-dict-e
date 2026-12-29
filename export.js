// Le fichier Excel pour Izy-Sales : colonne A = référence, colonne B = quantité, sans en-tête.
// Comme dans le fichier déjà importé avec succès, les deux colonnes sont des nombres :
// 0240 y est le nombre 240, qu'Izy-Sales a reconnu. Le format « 0000 » l'affiche 0240 dans Excel.
(function (racine) {
  "use strict";
  const enNode = typeof module !== "undefined" && module.exports;
  const XLSX = enNode ? require("./xlsx.mini.min.js") : racine.XLSX;
  const { controler } = enNode ? require("./commande.js") : racine.Commande;

  // Rend le contenu du fichier (ArrayBuffer). Refuse une commande vide ou incomplète.
  function creerExcel(commande) {
    if (!commande.lignes.length) throw new Error("La commande est vide.");
    if (controler(commande).some(c => c.bloquant)) throw new Error("Il reste des lignes incomplètes.");
    const classeur = XLSX.utils.book_new();
    const feuille = XLSX.utils.aoa_to_sheet(commande.lignes.map(l => [{ t: "n", v: Number(l.reference), z: "0000" }, l.quantite]));
    XLSX.utils.book_append_sheet(classeur, feuille, "Feuil1");
    return XLSX.write(classeur, { type: "array", bookType: "xlsx" });
  }

  const deux = n => String(n).padStart(2, "0");
  // « Nom du magasin - 29-12-2026.xlsx », sans les caractères interdits dans un nom de fichier.
  function nomFichier(magasin, d) {
    const nom = magasin.replace(/[\\/:*?"<>|\x00-\x1f]/g, " ").replace(/\s+/g, " ").replace(/^[ .]+|[ .]+$/g, "");
    return `${nom || "Commande"} - ${deux(d.getDate())}-${deux(d.getMonth() + 1)}-${d.getFullYear()}.xlsx`;
  }

  const api = { creerExcel, nomFichier };
  if (enNode) module.exports = api;
  else racine.Export = api;
})(typeof self !== "undefined" ? self : this);
