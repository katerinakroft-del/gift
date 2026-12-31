# Открытка «Стрельба из лука»

Интерактивная 3D-открытка: лучница бросает конверт и пробивает его стрелой, дальше подарок открывается нажатиями. Страница — `docs/index.html`, работает на телефоне и компьютере.

Содержимое подарка в странице зашифровано (AES-GCM). Ключ передаётся только в ссылке после `#k=` и в репозитории не хранится.

Сборка: `npm install`, затем `node build.mjs`. Для неё нужны `private/cert.webp` и `private/key.txt`, в репозиторий они не входят.

## Использовано

- [three.js](https://threejs.org), лицензия MIT.
- Модель лучницы: Quaternius, [Universal Base Characters](https://quaternius.itch.io/universal-base-characters) и [Modular Character Outfits — Fantasy](https://quaternius.itch.io/modular-character-outfits-fantasy), CC0 1.0. Пересборка: `assets/paint.py`, `assets/char.mjs`.
- Шрифт [Forum](https://fonts.google.com/specimen/Forum), SIL Open Font License 1.1.
