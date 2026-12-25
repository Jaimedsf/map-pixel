declare const __VERSION__: string
/** Verdadeiro só no app de iPhone (`vite build --mode ios`); o site não leva nada da parte nativa. */
declare const __IOS__: boolean
/** Verdadeiro só na compilação que se testa sozinha no simulador. */
declare const __SELFTEST__: boolean
