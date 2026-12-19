# Telegram bot profile

The profile copy and Mini App URL live in `telegram/profile.json`.

Preview the BotFather-ready text and character counts:

```sh
node scripts/telegram-profile.mjs
```

Apply the bot name, English and Russian descriptions, and menu button through the Bot API:

```sh
TELEGRAM_BOT_TOKEN=... node scripts/telegram-profile.mjs --apply
```

## BotFather checklist

1. Open [@BotFather](https://t.me/BotFather) and run `/mybots`.
2. Select `@backrooms_level0_bot`.
3. Upload `telegram/avatar.png` with **Edit Bot > Edit Photo** or `/setuserpic`.
4. Set **Edit Bot > Edit Name** to `The Backrooms`.
5. Use **Bot Settings > Configure Mini App > Main Mini App** and set `https://backrooms-rose.vercel.app/tg/`.
6. Use **Bot Settings > Menu Button > Configure Menu Button** and set the same URL with the label `Play`.
7. Do not add bot commands: the bot has no command server, so `/start` and custom commands would not answer. The Mini App button is the whole interaction.

The direct link for the Mini App is `https://t.me/backrooms_level0_bot?startapp`.
