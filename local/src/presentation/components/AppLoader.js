/**
 * AppLoader — loader global único (SVG animado).
 *
 * Reemplaza TODOS los esqueletos de la aplicación. Es un solo elemento
 * fijo a pantalla completa, centrado igual que el "Verificando..." del login
 * (assets/icons/animado.svg).
 *
 * Uso:
 *   import { appLoaderHtml } from '../../components/AppLoader.js';
 *   viewport.innerHTML = appLoaderHtml();
 *   // o con id para poder ocultarlo después:
 *   viewport.innerHTML = appLoaderHtml('Cargando...', 'mi-skeleton');
 */

const LOADER_SRC = 'assets/icons/animado.svg';

/**
 * @param {string} text Texto bajo la animación.
 * @param {string} id   Id opcional del elemento (compatibilidad con toggles existentes).
 */
export function appLoaderHtml(text = 'Cargando...', id = '') {
    const idAttr = id ? ` id="${id}"` : '';
    return `
        <div class="app-loader"${idAttr} role="status" aria-live="polite">
            <img class="app-loader-anim" src="${LOADER_SRC}" alt="" aria-hidden="true">
            <span class="app-loader-text">${text}</span>
        </div>
    `;
}

/** Quita todos los loaders presentes dentro de un contenedor. */
export function removeAppLoader(parent) {
    parent?.querySelectorAll?.('.app-loader').forEach(el => el.remove());
}
