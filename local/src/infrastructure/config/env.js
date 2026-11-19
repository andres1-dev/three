/**
 * Configuración de entorno y endpoints externos.
 */
export const ENV = Object.freeze({
    SUPABASE_URL: 'https://efocfgjunowtkrgxepbn.supabase.co',
    SUPABASE_KEY: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImVmb2NmZ2p1bm93dGtyZ3hlcGJuIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODg0NDY4NTMsImV4cCI6MjEwNDAyMjg1M30.zNT_9F-tYTt9_auHFehszbSkq8enCBm0ICheExMuOeM',
    FUNCTIONS_URL: 'https://efocfgjunowtkrgxepbn.supabase.co/functions/v1',
    EMAIL_FUNCTION_URL: 'https://efocfgjunowtkrgxepbn.supabase.co/functions/v1/emails',
    /**
     * INTERRUPTOR MAESTRO DE CACHÉ:
     * Si está en false (fase de pruebas / desarrollo), ningún dato de usuarios,
     * plantas ni perfiles se guardará en memoria ni en sessionStorage.
     * Siempre se traerán datos frescos directamente de las Edge Functions / BD.
     */
    ENABLE_CACHE: false,
    /**
     * VAPID_PUBLIC_KEY: clave pública VAPID para Web Push.
     * Es segura para exponer en el cliente (es pública por diseño).
     * Generada con: npx web-push generate-vapid-keys
     * Reemplazar el valor por la clave pública real de tus secrets de Supabase.
     */
    VAPID_PUBLIC_KEY: 'BEV5mGJVFo2YvHF6MfFKHAkhiD_h1-hGFuHO9gU1QovmzyDmlSYJzr4fd-8wPytNH1_-_zvHfW9smyscA9e90TM'
});

