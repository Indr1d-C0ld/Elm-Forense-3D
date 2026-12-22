# Scheda del repository GitHub

- **Nome**: Elm-Forense-3D
- **Visibilità**: pubblico
- **Licenza**: GPL-3.0 (file `LICENSE`; `package.json`: GPL-3.0-or-later)
- **Descrizione**: Sala di ricostruzione forense 3D di Dealey Plaza (22/11/1963), in italiano e in inglese: l'evento intero da filmati e foto, visita guidata, misure e linee di vista, studio balistico con sei armi e le prove del 1964, balistica sui corpi, frammenti, acustica, rating delle ipotesi, link e rapporto PDF. Babylon.js, React, Blender.
- **Sito**: https://timrouter.dns.army/elm-forense-3d/
- **Topic**: jfk, forensics, ballistics, external-ballistics, dealey-plaza, warren-commission, hsca, zapruder-film, 3d, babylonjs, react, typescript, simulation, history, acoustics, webgl, reconstruction, blender, makehuman, openstreetmap

Comandi (da lanciare solo dopo l'ok, dalla radice del repo):

```bash
gh repo create Indr1d-C0ld/Elm-Forense-3D --public --source . --remote origin \
  --description "Sala di ricostruzione forense 3D di Dealey Plaza (22/11/1963): traiettorie, balistica sui corpi, frammenti, acustica e rating delle ipotesi rispetto ai reperti. Babylon.js + React." \
  --homepage https://timrouter.dns.army/elm-forense-3d/
gh repo edit Indr1d-C0ld/Elm-Forense-3D --add-topic jfk,forensics,ballistics,dealey-plaza,warren-commission,3d,babylonjs,react,typescript,simulation,history,acoustics,webgl,reconstruction
git push -u origin main
```
