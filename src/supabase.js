import { createClient } from '@supabase/supabase-js'

// La clave anon/publishable está diseñada para estar en clientes web. RLS y
// las funciones SQL son las que protegen los datos; nunca usar service_role.
const url = import.meta.env.VITE_SUPABASE_URL || 'https://iglatqmofvfsovpijxsv.supabase.co'
const key = import.meta.env.VITE_SUPABASE_ANON_KEY || 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImlnbGF0cW1vZnZmc292cGlqeHN2Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTMwNTQ5MjgsImV4cCI6MjEwODYzMDkyOH0.iD9Ohy8-gv-xl0hRn_sayai4f_uCNqBPXm6myot-WtA'

export const isConfigured = Boolean(url && key)
export const supabase = isConfigured ? createClient(url, key) : null
