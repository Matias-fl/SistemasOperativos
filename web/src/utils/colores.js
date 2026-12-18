// Cada PID tiene siempre el mismo color en todos los componentes.
// Colores pensados para leerse sobre el fondo oscuro; después del octavo se repiten.
const PALETA = ['#4f9dff', '#f5a524', '#3ecf8e', '#f2617a', '#a78bfa', '#2dd4bf', '#f472b6', '#facc15']

export const colorProceso = (pid) => PALETA[(pid - 1) % PALETA.length]
