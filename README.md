<p align="center"><strong>English</strong> &nbsp; · &nbsp; <a href="./README.az.md">Azərbaycan dili</a> &nbsp; · &nbsp; <a href="./README.tr.md">Türkçe</a></p>

<h1 align="center"><img src="./public/museum.svg" width="32" alt=""> Memory Museum</h1>

<p align="center">Create an interactive 3D birthday website with five photos, voice wishes, a virtual cake and a letter. Share it with one link.</p>

<p align="center">
  <a href="https://birthday-museum-six.vercel.app/?lang=en"><strong>Make a gift ↗</strong></a>
  &nbsp; · &nbsp;
  <a href="https://github.com/Mister2314/birthday-museum/issues/new">Report a bug</a>
</p>

<p align="center">
  <img src="./docs/ticket.jpg" width="32%" alt="A birthday ticket for Deniz">
  <img src="./docs/museum.jpg" width="32%" alt="Exploring the gallery">
  <img src="./docs/cake.jpg" width="32%" alt="A strawberry cake with a bear">
</p>

## How it works

Choose a language on the first screen. Your friend can choose their own when they open the gift.

1. **Name the museum.** Enter your friend’s name and pick an optional song. The music starts when they tear their ticket.
2. **Fill the gallery.** Walk up to each of the five frames, add a photo and write a few words about that day. Your friend will wipe the dust away to reveal each memory.
3. **Light up the cake.** Write one to three wishes. Each gets a candle and an optional six-second voice message. Your friend lights the candles, makes a wish of their own and blows into the microphone. A star with their name appears before your letter opens.
4. **Send the gift.** Choose **Create gift**, preview it in a new tab and copy the full link.

Use **W A S D** on a keyboard or drag the on-screen joystick on a phone. The microphone is needed to blow out the candles. Recording a voice message is optional.

> Anyone with the full link can open the museum. Share it privately. You can also save an offline HTML copy. Switching languages changes the interface and leaves your words and recordings intact.

## Run locally

Use Node.js 22.12+ and npm.

```sh
git clone https://github.com/Mister2314/birthday-museum.git
cd birthday-museum
npm ci
npm run dev
```

Open the address Vite prints. Local gift links work on that computer while the server is running. Use the live site for gifts you want to send.

## Contribute

Fork the repository, create a branch and use the table below to find where to start.

| Change | Files |
| --- | --- |
| Interface translations | [`messages.ts`](./src/messages.ts) · [`i18n.ts`](./src/i18n.ts) |
| Ticket and gallery | [`TicketGate.tsx`](./src/components/TicketGate.tsx) · [`MuseumScene.ts`](./src/scene/MuseumScene.ts) |
| Cake and star sequence | [`shortcake.ts`](./src/scene/shortcake.ts) · [`Ascent.tsx`](./src/components/Ascent.tsx) |
| Saving and sharing | [`gift.ts`](./src/gift.ts) · [`link.ts`](./src/link.ts) · [`gift.js`](./api/gift.js) |

Check your changes in all three languages on a narrow screen. Run the checks below, then open a pull request with a short description and a screenshot for visual changes. Use sample photos and leave private gift links out of issues and pull requests.

```sh
npx tsc -b --noEmit
npx tsc --noEmit
npx oxlint src api
npm run build
```
