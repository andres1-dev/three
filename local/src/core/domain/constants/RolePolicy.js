/**
 * RolePolicy.js
 * Política pura de jerarquía y permisos sobre roles de usuario.
 *
 * Reglas de negocio (espejo exacto de la Edge Function /personas):
 *   1. Solo ADMIN puede editar su propia cuenta; ningún otro rol puede
 *      editarse a sí mismo desde Personas (debe usar Perfil).
 *   2. Nadie puede modificar a un usuario de su mismo nivel o superior
 *      (un MODERATOR no puede editar a otro MODERATOR ni a un ADMIN).
 *   3. Solo ADMIN y MODERATOR gestionan usuarios.
 *   4. ADMIN puede modificar a todos los roles por debajo de ADMIN.
 *   5. MODERATOR solo puede crear/modificar roles estrictamente por debajo
 *      de MODERATOR (nunca ADMIN ni MODERATOR).
 *   6. Solo ADMIN puede crear/otorgar roles ADMIN y MODERATOR.
 *
 * Este archivo NO toca DOM ni Supabase: es 100% reutilizable.
 */

import { Roles } from './Roles.js';
import { AccessConfig } from './AccessConfig.js';

/** Peso jerárquico de cada rol (mayor = más privilegios). */
export const ROLE_RANK = Object.freeze({
    [Roles.ADMIN]:         100,
    [Roles.MODERATOR]:      80,
    [Roles.USER_P]:         60,
    [Roles.USER_C]:         55,
    [Roles.USER_I]:         50,
    [Roles.GUEST]:          20,
    [Roles.PENDIENTE]:      10,
    [Roles.DESHABILITADO]:   0,
});

/** Roles que un ADMIN puede asignar al crear/editar (de menor a mayor privilegio). */
export const ADMIN_ASSIGNABLE_ROLES = Object.freeze([
    Roles.GUEST,
    Roles.USER_I,
    Roles.USER_C,
    Roles.USER_P,
    Roles.MODERATOR,
    Roles.ADMIN,
]);

/** Roles que un MODERATOR puede asignar (siempre por debajo de él). */
export const MODERATOR_ASSIGNABLE_ROLES = Object.freeze([
    Roles.GUEST,
    Roles.USER_I,
    Roles.USER_C,
    Roles.USER_P,
]);

/** Estados operativos adicionales que solo se usan al editar. */
export const EDIT_ONLY_ROLES = Object.freeze([
    Roles.PENDIENTE,
    Roles.DESHABILITADO,
]);

export class RolePolicy {
    /** Normaliza cualquier variante de rol al estándar del sistema. */
    static normalize(rol) {
        if (!rol) return '';
        return AccessConfig.normalizeRole(rol);
    }

    /** Peso jerárquico del rol (-1 si no se reconoce). */
    static rank(rol) {
        const norm = RolePolicy.normalize(rol);
        return Object.prototype.hasOwnProperty.call(ROLE_RANK, norm) ? ROLE_RANK[norm] : -1;
    }

    static isKnown(rol) {
        return RolePolicy.rank(rol) >= 0;
    }

    static isAdmin(rol) {
        return RolePolicy.normalize(rol) === Roles.ADMIN;
    }

    /** ADMIN o MODERATOR: únicos roles con capacidad de gestión. */
    static isStaff(rol) {
        const norm = RolePolicy.normalize(rol);
        return norm === Roles.ADMIN || norm === Roles.MODERATOR;
    }

    /** ¿Puede crear usuarios / plantas? */
    static canManageUsers(rol) {
        return RolePolicy.isStaff(rol);
    }

    /** ¿Puede crear y editar plantas (talleres)? */
    static canManagePlants(rol) {
        return RolePolicy.isStaff(rol);
    }

    /**
     * ¿El actor puede modificar a un usuario que hoy tiene `targetRol`?
     * Exige jerarquía estricta: el objetivo debe estar por debajo del actor.
     */
    static canManageRole(actorRol, targetRol) {
        if (!RolePolicy.isStaff(actorRol)) return false;
        if (!RolePolicy.isKnown(targetRol)) return false;
        return RolePolicy.rank(actorRol) > RolePolicy.rank(targetRol);
    }

    /**
     * ¿El actor puede otorgar `newRol` (al crear o al reasignar)?
     * ADMIN puede otorgar cualquier rol, incluido ADMIN.
     * MODERATOR solo roles estrictamente por debajo de MODERATOR.
     */
    static canAssignRole(actorRol, newRol) {
        const actor = RolePolicy.normalize(actorRol);
        const nuevo = RolePolicy.normalize(newRol);

        if (!RolePolicy.isKnown(nuevo)) return false;
        if (actor === Roles.ADMIN) return true;
        if (actor === Roles.MODERATOR) {
            return RolePolicy.rank(nuevo) < RolePolicy.rank(Roles.MODERATOR);
        }
        return false;
    }

    /** ¿El actor y el objetivo son la misma persona? */
    static isSameUser(actor = {}, target = {}) {
        const aId = String(actor.id || '').trim().toLowerCase();
        const tId = String(target.id || '').trim().toLowerCase();
        if (aId && tId && aId === tId) return true;

        const aMail = String(actor.email || '').trim().toLowerCase();
        const tMail = String(target.email || '').trim().toLowerCase();
        return Boolean(aMail && tMail && aMail === tMail);
    }

    /**
     * Regla completa para editar un colaborador.
     * - ADMIN puede editar su propia cuenta.
     * - Cualquier otro rol NO puede editarse a sí mismo.
     * - Fuera de la propia cuenta, aplica jerarquía estricta.
     * @param {{actorRole:string, actorId?:string, actorEmail?:string,
     *          targetRole:string, targetId?:string, targetEmail?:string}} ctx
     */
    static canEditUser(ctx = {}) {
        const esMismoUsuario = RolePolicy.isSameUser(
            { id: ctx.actorId, email: ctx.actorEmail },
            { id: ctx.targetId, email: ctx.targetEmail }
        );

        if (esMismoUsuario) {
            return RolePolicy.isAdmin(ctx.actorRole);
        }

        return RolePolicy.canManageRole(ctx.actorRole, ctx.targetRole);
    }

    /** Roles ofrecidos al CREAR un usuario según el rol del actor. */
    static creatableRoles(actorRol) {
        const actor = RolePolicy.normalize(actorRol);
        if (actor === Roles.ADMIN) return [...ADMIN_ASSIGNABLE_ROLES];
        if (actor === Roles.MODERATOR) return [...MODERATOR_ASSIGNABLE_ROLES];
        return [];
    }

    /**
     * Roles ofrecidos al EDITAR un usuario.
     * @param {string} actorRol
     * @param {string} [currentRol] rol actual del objetivo (se conserva siempre)
     */
    static assignableRoles(actorRol, currentRol = '') {
        const actor = RolePolicy.normalize(actorRol);
        const actual = RolePolicy.normalize(currentRol);

        let base = [];
        if (actor === Roles.ADMIN) {
            base = [...ADMIN_ASSIGNABLE_ROLES, ...EDIT_ONLY_ROLES];
        } else if (actor === Roles.MODERATOR) {
            base = [...MODERATOR_ASSIGNABLE_ROLES, ...EDIT_ONLY_ROLES];
        }

        // Nunca ofrecer roles fuera de la jerarquía permitida.
        base = base.filter(r => RolePolicy.canAssignRole(actor, r));

        // El rol actual siempre debe aparecer seleccionado (aunque no se pueda otorgar a otros).
        if (actual && !base.includes(actual)) base.unshift(actual);

        return base;
    }

    /** Mensaje legible del motivo por el que se bloquea la edición. */
    static explainEditDenied(ctx = {}) {
        const actorRole = RolePolicy.normalize(ctx.actorRole);
        const targetRole = RolePolicy.normalize(ctx.targetRole);

        if (!actorRole || !RolePolicy.isKnown(actorRole)) {
            return 'No se pudo verificar tu rol. Vuelve a iniciar sesión.';
        }
        if (!RolePolicy.isStaff(actorRole)) {
            return 'Tu rol solo puede consultar el directorio.';
        }
        if (RolePolicy.isSameUser(
            { id: ctx.actorId, email: ctx.actorEmail },
            { id: ctx.targetId, email: ctx.targetEmail }
        )) {
            return 'Solo un administrador puede editar su propia cuenta desde Personas. Usa tu Perfil.';
        }
        if (!RolePolicy.isKnown(targetRole)) {
            return 'El rol de este usuario no es válido.';
        }
        if (RolePolicy.rank(actorRole) <= RolePolicy.rank(targetRole)) {
            return 'No puedes modificar a un usuario de tu mismo nivel o superior.';
        }
        return 'No tienes permisos para modificar a este usuario.';
    }
}

export default RolePolicy;
