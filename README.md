# Ночная семёрка

Браузерная игра: ночная зимняя дорога и дрифт на ВАЗ-2107. Откройте `index.html` через любой статический сервер.

## Управление

Руль выбирается в меню, в настройках или клавишей `T`.

- Клавиатура: `W` `S` газ и тормоз, `A` `D` руль, пробел ручник.
- Мышь: `W` вперёд, `S` тормоз и назад, пробел ручник, руль стоит ровно по крестику на экране: в центре прямо, правее вправо, левее влево. В заносе уведите крестик против заноса: ближе к центру угол растёт, дальше от центра машина выпрямляется. Правая кнопка крутит камеру, `Esc` ставит паузу и отпускает мышь.

## Звуки

- Мотор: [Lada 2101 - engine and exhaust sound](https://commons.wikimedia.org/wiki/File:Lada_2101_-_engine_and_exhaust_sound_(YouTube_yh69aBgYD30).opus), Adrian _ (Adrijen), [CC BY 3.0](https://creativecommons.org/licenses/by/3.0/), нарезана на кольца и обработана.
- Снег: [Walking on snow sound](https://opengameart.org/content/walking-on-snow-sound), IgnasD, CC0.

## Общий топ

Рекорды всех игроков хранит Firebase. Пока `lb.js` пустой, рекорды остаются в браузере.

1. В [консоли Firebase](https://console.firebase.google.com/) создайте проект.
2. Authentication → Sign-in method: включите Google и Anonymous. В Settings → Authorized domains добавьте `yangisss.github.io`.
3. Realtime Database: создайте базу и вставьте во вкладку Rules содержимое `database.rules.json`.
4. Настройки проекта → Ваши приложения → веб: скопируйте `firebaseConfig` в `lb.js`.
