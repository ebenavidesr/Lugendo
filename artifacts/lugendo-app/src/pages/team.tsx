import { useState, useMemo, useRef } from "react";
import { Plus, Mail, Pencil, UserPlus, KeyRound, Search, Check, X, HelpCircle } from "lucide-react";
import {
  useListUsers, useCreateUser, useUpdateUser,
  useSendInvitations, useListTrips, useListAgencies, getListAgenciesQueryKey,
} from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import type { User, UserRole } from "@workspace/api-client-react";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter,
} from "@/components/ui/dialog";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import { useToast } from "@/hooks/use-toast";
import { useAuth } from "@/hooks/use-auth";
import { EstadoBadge, type EstadoTone } from "@/components/estado-badge";

// ── Password rules (same as traveler register) ────────────────────────────────

const PASSWORD_RULES = [
  { label: "Mínimo 8 caracteres",                    test: (p: string) => p.length >= 8 },
  { label: "Al menos una mayúscula",                  test: (p: string) => /[A-Z]/.test(p) },
  { label: "Al menos una minúscula",                  test: (p: string) => /[a-z]/.test(p) },
  { label: "Al menos un número",                      test: (p: string) => /[0-9]/.test(p) },
  { label: "Al menos un carácter especial (!@#$…)",   test: (p: string) => /[^A-Za-z0-9]/.test(p) },
];

function isStrongPassword(p: string) {
  return PASSWORD_RULES.every(r => r.test(p));
}

function PasswordRequirements({ password }: { password: string }) {
  return (
    <ul className="space-y-1.5 text-sm">
      {PASSWORD_RULES.map((rule) => {
        const ok = rule.test(password);
        return (
          <li key={rule.label} className="flex items-center gap-2">
            {ok
              ? <Check className="w-3.5 h-3.5 shrink-0 text-green-600" />
              : <X     className="w-3.5 h-3.5 shrink-0 text-muted-foreground/60" />}
            <span className={ok ? "text-green-700" : "text-muted-foreground"}>{rule.label}</span>
          </li>
        );
      })}
    </ul>
  );
}

// ── Constants ─────────────────────────────────────────────────────────────────

const roleTone: Record<UserRole, EstadoTone> = {
  admin:    "red",    // acceso máximo
  manager:  "indigo", // rol relevante
  agent:    "amber",  // rol operativo
  advisor:  "terra",  // agencia unipersonal
  traveler: "green",  // usuario final — nota: mismo tono que "estado: activo" en otras páginas (#176, hallazgo de la auditoría); no se introdujo un 7º color ajeno a la paleta solo para separarlos, queda documentado como decisión pendiente si se quiere resolver del todo
};

const roleLabel: Record<UserRole, string> = {
  admin: "Admin", manager: "Manager", agent: "Agente", advisor: "Asesor de Viajes", traveler: "Viajero",
};

const ROLE_OPTIONS: { value: UserRole; label: string }[] = [
  { value: "admin",    label: "Admin" },
  { value: "manager",  label: "Manager" },
  { value: "agent",    label: "Agente" },
  { value: "advisor",  label: "Asesor de Viajes" },
  { value: "traveler", label: "Viajero" },
];

export function RoleBadge({ role }: { role: UserRole }) {
  return <EstadoBadge tone={roleTone[role] ?? "amber"} label={roleLabel[role] ?? role} />;
}

function fmt(date: string) {
  return new Date(date).toLocaleDateString("es-ES", { day: "2-digit", month: "short", year: "numeric" });
}

export function ActiveBadge({ active }: { active: boolean }) {
  return <EstadoBadge tone={active ? "green" : "duna"} label={active ? "Activo" : "Inactivo"} />;
}

export function StatusBadge({ user }: { user: Pick<User, "status" | "active"> }) {
  if (user.status === "pending") {
    return <EstadoBadge tone="amber" label="Pendiente de aprobación" />;
  }
  if (user.status === "rejected") {
    return <EstadoBadge tone="red" label="Rechazado" />;
  }
  return <ActiveBadge active={user.active} />;
}

export function AgencyBadge({ name }: { name: string | null | undefined }) {
  if (!name) {
    return <span className="text-[11px] text-muted-foreground italic">Sin agencia</span>;
  }
  return <span className="text-[13px]" style={{ color: "var(--noche)" }}>{name}</span>;
}

// ── Create User Dialog ────────────────────────────────────────────────────────

function CreateUserDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { toast } = useToast();
  const qc = useQueryClient();
  const createUser = useCreateUser();
  const { data: agencies } = useListAgencies();

  const empty = { firstName: "", lastName: "", email: "", role: "agent" as UserRole, agencyId: null as number | null, password: "", confirm: "" };
  const [form, setForm] = useState(empty);
  const [errors, setErrors] = useState<Partial<Record<keyof typeof empty, string>>>({});
  const emailRef = useRef<HTMLInputElement>(null);
  const set = (p: Partial<typeof form>) => setForm(f => ({ ...f, ...p }));

  const needsAgency = form.role !== "traveler";
  const passwordStrong = isStrongPassword(form.password);
  const passwordsMatch = form.password === form.confirm;

  const canSubmit =
    (form.firstName ?? "").trim() &&
    (form.lastName ?? "").trim() &&
    form.role &&
    (!needsAgency || form.agencyId) &&
    passwordStrong &&
    passwordsMatch &&
    !createUser.isPending;

  const handleSubmit = () => {
    const liveEmail = emailRef.current?.value ?? form.email;

    const errs: typeof errors = {};
    if (!(form.firstName ?? "").trim()) errs.firstName = "El nombre es obligatorio";
    if (!(form.lastName ?? "").trim()) errs.lastName = "Los apellidos son obligatorios";
    if (!liveEmail.trim()) errs.email = "El email es obligatorio";
    if (needsAgency && !form.agencyId) errs.agencyId = "La agencia es obligatoria para este rol";
    if (!passwordStrong) errs.password = "La contraseña no cumple los requisitos";
    if (!passwordsMatch) errs.confirm = "Las contraseñas no coinciden";
    if (Object.keys(errs).length) { setErrors(errs); return; }
    setErrors({});

    const fullName = `${form.firstName.trim()} ${form.lastName.trim()}`;
    createUser.mutate(
      { data: { name: fullName, email: liveEmail.trim(), role: form.role, agencyId: needsAgency ? form.agencyId : undefined, password: form.password } },
      {
        onSuccess: (u) => {
          qc.invalidateQueries({ queryKey: ["/api/users"] });
          toast({ title: `Usuario "${u.name}" creado correctamente` });
          setForm(empty);
          if (emailRef.current) emailRef.current.value = "";
          onClose();
        },
        onError: () => toast({ variant: "destructive", title: "Error al crear el usuario. El email puede estar en uso." }),
      }
    );
  };

  const handleClose = () => {
    setForm(empty);
    setErrors({});
    if (emailRef.current) emailRef.current.value = "";
    onClose();
  };

  return (
    <Dialog open={open} onOpenChange={v => !v && handleClose()}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle className="font-display flex items-center gap-2">
            <UserPlus className="w-4 h-4" style={{ color: "var(--terra)" }} />
            Crear usuario
          </DialogTitle>
        </DialogHeader>

        <div className="space-y-3 py-1">
          {/* Name + Last name */}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="text-[12px] font-medium block mb-1.5" style={{ color: "var(--noche)" }}>Nombre *</label>
              <Input
                placeholder="Ana"
                value={form.firstName}
                onChange={e => { set({ firstName: e.target.value }); setErrors(er => ({ ...er, firstName: undefined })); }}
                autoFocus
              />
              {errors.firstName && <p className="text-[11px] text-destructive mt-1">{errors.firstName}</p>}
            </div>
            <div>
              <label className="text-[12px] font-medium block mb-1.5" style={{ color: "var(--noche)" }}>Apellidos *</label>
              <Input
                placeholder="García López"
                value={form.lastName}
                onChange={e => { set({ lastName: e.target.value }); setErrors(er => ({ ...er, lastName: undefined })); }}
              />
              {errors.lastName && <p className="text-[11px] text-destructive mt-1">{errors.lastName}</p>}
            </div>
          </div>

          {/* Email + Role */}
          <div className="grid grid-cols-2 gap-3">
            <div className="col-span-2 sm:col-span-1">
              <label className="text-[12px] font-medium block mb-1.5" style={{ color: "var(--noche)" }}>Email *</label>
              {/* Bug recurrente: el autocompletado/gestor de contraseñas del navegador reconoce el formulario completo (nombre+email+contraseña) como un registro y captura el teclado. Mitigación validada (ver login.tsx): NO usar readOnly-hasta-foco (desbloquear en onFocus provoca que el campo se "active y desactive" al escribir, tanto en Safari como en Chrome). En su lugar: campo no controlado (defaultValue, sin `value`) y relectura del valor real del DOM (emailRef) justo antes de validar/enviar. */}
              <Input
                inputMode="text"
                autoComplete="off"
                data-lpignore="true"
                data-1p-ignore="true"
                autoCapitalize="off"
                autoCorrect="off"
                spellCheck={false}
                placeholder="Correo del usuario"
                ref={emailRef}
                defaultValue={form.email}
                onChange={e => { set({ email: e.target.value }); setErrors(er => ({ ...er, email: undefined })); }}
              />
              {errors.email && <p className="text-[11px] text-destructive mt-1">{errors.email}</p>}
            </div>
            <div className="col-span-2 sm:col-span-1">
              <label className="text-[12px] font-medium block mb-1.5" style={{ color: "var(--noche)" }}>Rol *</label>
              <Select value={form.role} onValueChange={v => { set({ role: v as UserRole }); setErrors(er => ({ ...er, agencyId: undefined })); }}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  {ROLE_OPTIONS.map(o => (
                    <SelectItem key={o.value} value={o.value}>{o.label}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          {/* Agencia */}
          {needsAgency && (
            <div>
              <label className="text-[12px] font-medium block mb-1.5" style={{ color: "var(--noche)" }}>Agencia *</label>
              <Select value={form.agencyId ? String(form.agencyId) : ""} onValueChange={v => { set({ agencyId: Number(v) }); setErrors(er => ({ ...er, agencyId: undefined })); }}>
                <SelectTrigger><SelectValue placeholder="Selecciona una agencia" /></SelectTrigger>
                <SelectContent>
                  {agencies?.map(a => (
                    <SelectItem key={a.id} value={String(a.id)}>{a.name}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
              {errors.agencyId && <p className="text-[11px] text-destructive mt-1">{errors.agencyId}</p>}
            </div>
          )}

          {/* Password */}
          <div>
            <div className="flex items-center gap-1.5 mb-1.5">
              <label className="text-[12px] font-medium" style={{ color: "var(--noche)" }}>Contraseña *</label>
              <Popover>
                <PopoverTrigger asChild>
                  <button type="button" className="text-muted-foreground hover:text-foreground">
                    <HelpCircle className="w-3.5 h-3.5" />
                  </button>
                </PopoverTrigger>
                <PopoverContent className="w-64 p-3" side="right">
                  <p className="text-[12px] font-medium mb-2" style={{ color: "var(--noche)" }}>Requisitos</p>
                  <PasswordRequirements password={form.password} />
                </PopoverContent>
              </Popover>
            </div>
            <Input
              type="password"
              autoComplete="new-password"
              placeholder="••••••••"
              value={form.password}
              onChange={e => { set({ password: e.target.value }); setErrors(er => ({ ...er, password: undefined })); }}
            />
            {errors.password && <p className="text-[11px] text-destructive mt-1">{errors.password}</p>}
            {/* Live requirements bar */}
            {form.password && (
              <div className="mt-2 flex gap-1">
                {PASSWORD_RULES.map(r => (
                  <div
                    key={r.label}
                    className="flex-1 h-1 rounded-full transition-colors"
                    style={{ background: r.test(form.password) ? "var(--terra)" : "var(--duna)" }}
                  />
                ))}
              </div>
            )}
          </div>

          {/* Confirm password */}
          <div>
            <label className="text-[12px] font-medium block mb-1.5" style={{ color: "var(--noche)" }}>Repetir contraseña *</label>
            <Input
              type="password"
              autoComplete="new-password"
              placeholder="••••••••"
              value={form.confirm}
              onChange={e => { set({ confirm: e.target.value }); setErrors(er => ({ ...er, confirm: undefined })); }}
            />
            {form.confirm && !passwordsMatch && (
              <p className="text-[11px] text-destructive mt-1">Las contraseñas no coinciden</p>
            )}
            {form.confirm && passwordsMatch && form.confirm.length > 0 && (
              <p className="text-[11px] mt-1 flex items-center gap-1" style={{ color: "var(--green)" }}>
                <Check className="w-3 h-3" /> Las contraseñas coinciden
              </p>
            )}
          </div>
        </div>

        <DialogFooter className="pt-2">
          <Button variant="outline" onClick={handleClose}>Cancelar</Button>
          <Button
            disabled={!canSubmit}
            onClick={handleSubmit}
            style={{ background: "var(--terra)", color: "var(--arena)" }}
          >
            {createUser.isPending ? "Creando…" : "Crear usuario"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

// ── Edit User Dialog ──────────────────────────────────────────────────────────

function EditUserDialog({ user, onClose }: { user: User; onClose: () => void }) {
  const { toast } = useToast();
  const qc = useQueryClient();
  const updateUser = useUpdateUser();
  const { user: me } = useAuth();
  const { data: agencies } = useListAgencies();

  // Split existing full name into first / last
  const [firstInit, ...restInit] = user.name.split(" ");
  const lastInit = restInit.join(" ");

  const [form, setForm] = useState({
    firstName: firstInit ?? "",
    lastName:  lastInit  ?? "",
    email:     user.email,
    role:      user.role,
    agencyId:  user.agencyId ?? null as number | null,
    active:    user.active,
    password:  "",
    confirm:   "",
  });
  const [errors, setErrors] = useState<Partial<Record<keyof typeof form, string>>>({});
  const emailRef = useRef<HTMLInputElement>(null);
  const set = (p: Partial<typeof form>) => setForm(f => ({ ...f, ...p }));

  const isSelf = me?.id === user.id;

  // Password validation only when the user is setting a new one
  const changingPwd    = form.password.length > 0;
  const passwordStrong = changingPwd ? isStrongPassword(form.password) : true;
  const passwordsMatch = changingPwd ? form.password === form.confirm  : true;

  const canSave =
    (form.firstName ?? "").trim() &&
    (form.lastName ?? "").trim() &&
    passwordStrong &&
    passwordsMatch &&
    !updateUser.isPending;

  const handleSave = () => {
    const liveEmail = emailRef.current?.value ?? form.email;

    const errs: typeof errors = {};
    if (!(form.firstName ?? "").trim()) errs.firstName = "El nombre es obligatorio";
    if (!(form.lastName ?? "").trim())  errs.lastName  = "Los apellidos son obligatorios";
    if (!liveEmail.trim())              errs.email     = "El email es obligatorio";
    if (changingPwd && !passwordStrong) errs.password = "La contraseña no cumple los requisitos";
    if (changingPwd && !passwordsMatch) errs.confirm  = "Las contraseñas no coinciden";
    if (Object.keys(errs).length) { setErrors(errs); return; }
    setErrors({});

    const fullName = `${form.firstName.trim()} ${form.lastName.trim()}`;
    const patch: Record<string, unknown> = {};
    if (fullName    !== user.name)   patch.name   = fullName;
    if (liveEmail   !== user.email)  patch.email  = liveEmail.trim();
    if (form.role     !== user.role)          patch.role     = form.role;
    if (form.agencyId !== (user.agencyId ?? null)) patch.agencyId = form.agencyId;
    if (form.active   !== user.active)        patch.active   = form.active;
    if (changingPwd)                 patch.password = form.password;

    if (Object.keys(patch).length === 0) { onClose(); return; }

    updateUser.mutate(
      { userId: user.id, data: patch },
      {
        onSuccess: (u) => {
          qc.invalidateQueries({ queryKey: ["/api/users"] });
          toast({ title: `Usuario "${u.name}" actualizado` });
          onClose();
        },
        onError: () => toast({ variant: "destructive", title: "Error al actualizar el usuario" }),
      }
    );
  };

  return (
    <Dialog open onOpenChange={v => !v && onClose()}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle className="font-display flex items-center gap-2">
            <Pencil className="w-4 h-4" style={{ color: "var(--indigo)" }} />
            Editar usuario
          </DialogTitle>
        </DialogHeader>

        <div className="space-y-3 py-1">
          {/* Nombre + Apellidos */}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="text-[12px] font-medium block mb-1.5" style={{ color: "var(--noche)" }}>Nombre *</label>
              <Input
                placeholder="Ana"
                value={form.firstName}
                autoFocus
                onChange={e => { set({ firstName: e.target.value }); setErrors(er => ({ ...er, firstName: undefined })); }}
              />
              {errors.firstName && <p className="text-[11px] text-destructive mt-1">{errors.firstName}</p>}
            </div>
            <div>
              <label className="text-[12px] font-medium block mb-1.5" style={{ color: "var(--noche)" }}>Apellidos *</label>
              <Input
                placeholder="García López"
                value={form.lastName}
                onChange={e => { set({ lastName: e.target.value }); setErrors(er => ({ ...er, lastName: undefined })); }}
              />
              {errors.lastName && <p className="text-[11px] text-destructive mt-1">{errors.lastName}</p>}
            </div>
          </div>

          {/* Email + Rol */}
          <div className="grid grid-cols-2 gap-3">
            <div className="col-span-2 sm:col-span-1">
              <label className="text-[12px] font-medium block mb-1.5" style={{ color: "var(--noche)" }}>Email *</label>
              {/* Bug recurrente: el autocompletado/gestor de contraseñas del navegador reconoce el formulario completo (nombre+email+contraseña) como un registro y captura el teclado. Mitigación validada (ver login.tsx): NO usar readOnly-hasta-foco (desbloquear en onFocus provoca que el campo se "active y desactive" al escribir, tanto en Safari como en Chrome). En su lugar: campo no controlado (defaultValue, sin `value`) y relectura del valor real del DOM (emailRef) justo antes de validar/enviar. */}
              <Input
                inputMode="text"
                autoComplete="off"
                data-lpignore="true"
                data-1p-ignore="true"
                autoCapitalize="off"
                autoCorrect="off"
                spellCheck={false}
                ref={emailRef}
                defaultValue={form.email}
                onChange={e => { set({ email: e.target.value }); setErrors(er => ({ ...er, email: undefined })); }}
              />
              {errors.email && <p className="text-[11px] text-destructive mt-1">{errors.email}</p>}
            </div>
            <div className="col-span-2 sm:col-span-1">
              <label className="text-[12px] font-medium block mb-1.5" style={{ color: "var(--noche)" }}>Rol</label>
              <Select value={form.role} onValueChange={v => set({ role: v as UserRole })} disabled={isSelf}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  {ROLE_OPTIONS.map(o => (
                    <SelectItem key={o.value} value={o.value}>{o.label}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
              {isSelf && <p className="text-[11px] text-muted-foreground mt-1">No puedes cambiar tu propio rol</p>}
            </div>
          </div>

          {/* Agencia */}
          {form.role !== "traveler" && (
            <div>
              <label className="text-[12px] font-medium block mb-1.5" style={{ color: "var(--noche)" }}>Agencia</label>
              <Select value={form.agencyId ? String(form.agencyId) : "none"} onValueChange={v => set({ agencyId: v === "none" ? null : Number(v) })}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">Sin agencia</SelectItem>
                  {agencies?.map(a => (
                    <SelectItem key={a.id} value={String(a.id)}>{a.name}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          )}

          {/* Estado */}
          <div>
            <label className="text-[12px] font-medium block mb-1.5" style={{ color: "var(--noche)" }}>Estado</label>
            <Select value={form.active ? "active" : "inactive"} onValueChange={v => set({ active: v === "active" })} disabled={isSelf}>
              <SelectTrigger className="w-40"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="active">Activo</SelectItem>
                <SelectItem value="inactive">Inactivo</SelectItem>
              </SelectContent>
            </Select>
          </div>

          {/* Nueva contraseña (opcional) */}
          <div>
            <div className="flex items-center gap-1.5 mb-1.5">
              <label className="text-[12px] font-medium" style={{ color: "var(--noche)" }}>
                Nueva contraseña
              </label>
              <span className="text-[11px] text-muted-foreground">(dejar vacío para no cambiar)</span>
              {changingPwd && (
                <Popover>
                  <PopoverTrigger asChild>
                    <button type="button" className="text-muted-foreground hover:text-foreground">
                      <HelpCircle className="w-3.5 h-3.5" />
                    </button>
                  </PopoverTrigger>
                  <PopoverContent className="w-64 p-3" side="right">
                    <p className="text-[12px] font-medium mb-2" style={{ color: "var(--noche)" }}>Requisitos</p>
                    <PasswordRequirements password={form.password} />
                  </PopoverContent>
                </Popover>
              )}
            </div>
            <Input
              type="password"
              autoComplete="new-password"
              placeholder="••••••••"
              value={form.password}
              onChange={e => { set({ password: e.target.value, confirm: "" }); setErrors(er => ({ ...er, password: undefined, confirm: undefined })); }}
            />
            {errors.password && <p className="text-[11px] text-destructive mt-1">{errors.password}</p>}
            {changingPwd && (
              <div className="mt-2 flex gap-1">
                {PASSWORD_RULES.map(r => (
                  <div
                    key={r.label}
                    className="flex-1 h-1 rounded-full transition-colors"
                    style={{ background: r.test(form.password) ? "var(--terra)" : "var(--duna)" }}
                  />
                ))}
              </div>
            )}
          </div>

          {/* Confirmar contraseña — solo visible si se está cambiando */}
          {changingPwd && (
            <div>
              <label className="text-[12px] font-medium block mb-1.5" style={{ color: "var(--noche)" }}>Repetir contraseña *</label>
              <Input
                type="password"
                autoComplete="new-password"
                placeholder="••••••••"
                value={form.confirm}
                onChange={e => { set({ confirm: e.target.value }); setErrors(er => ({ ...er, confirm: undefined })); }}
              />
              {form.confirm && !passwordsMatch && (
                <p className="text-[11px] text-destructive mt-1">Las contraseñas no coinciden</p>
              )}
              {form.confirm && passwordsMatch && (
                <p className="text-[11px] mt-1 flex items-center gap-1" style={{ color: "var(--green)" }}>
                  <Check className="w-3 h-3" /> Las contraseñas coinciden
                </p>
              )}
            </div>
          )}
        </div>

        <DialogFooter className="pt-2">
          <Button variant="outline" onClick={onClose}>Cancelar</Button>
          <Button
            disabled={!canSave}
            onClick={handleSave}
            style={{ background: "var(--indigo)", color: "white" }}
          >
            {updateUser.isPending ? "Guardando…" : "Guardar cambios"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

// ── Invite Travelers Dialog ───────────────────────────────────────────────────

function InviteDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { toast } = useToast();
  const qc = useQueryClient();
  const invite = useSendInvitations();
  const { data: trips } = useListTrips();

  const [tripId, setTripId] = useState("");
  const [emails, setEmails] = useState("");

  const handleSend = () => {
    if (!tripId) { toast({ variant: "destructive", title: "Selecciona un viaje" }); return; }
    const list = emails.split(/[\n,]+/).map(e => e.trim()).filter(Boolean);
    if (!list.length) { toast({ variant: "destructive", title: "Introduce al menos un email" }); return; }
    invite.mutate(
      { tripId: parseInt(tripId), data: { invitees: list.map(email => ({ email })) } },
      {
        onSuccess: () => {
          qc.invalidateQueries({ queryKey: ["/api/trips"] });
          toast({ title: `${list.length} invitación${list.length > 1 ? "es" : ""} enviada${list.length > 1 ? "s" : ""}` });
          setTripId(""); setEmails(""); onClose();
        },
        onError: () => toast({ variant: "destructive", title: "Error al enviar invitaciones" }),
      }
    );
  };

  return (
    <Dialog open={open} onOpenChange={v => !v && onClose()}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle className="font-display flex items-center gap-2">
            <Mail className="w-4 h-4" style={{ color: "var(--terra)" }} />
            Invitar viajeros
          </DialogTitle>
        </DialogHeader>

        <div className="space-y-4 py-1">
          <div>
            <label className="text-[12px] font-medium block mb-1.5" style={{ color: "var(--noche)" }}>Viaje *</label>
            <Select value={tripId} onValueChange={setTripId}>
              <SelectTrigger><SelectValue placeholder="Selecciona un viaje" /></SelectTrigger>
              <SelectContent>
                {trips?.map(t => (
                  <SelectItem key={t.id} value={String(t.id)}>
                    {t.name}{t.startDate ? ` · ${new Date(t.startDate).toLocaleDateString("es-ES", { day: "2-digit", month: "short", year: "numeric" })}` : ""}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div>
            <label className="text-[12px] font-medium block mb-1.5" style={{ color: "var(--noche)" }}>Emails de los viajeros *</label>
            <Textarea
              placeholder={"ana@ejemplo.com\ncarlo@ejemplo.com"}
              rows={4}
              value={emails}
              onChange={e => setEmails(e.target.value)}
            />
            <p className="text-[11px] text-muted-foreground mt-1">Un email por línea o separados por coma</p>
          </div>
        </div>

        <DialogFooter className="pt-2">
          <Button variant="outline" onClick={onClose}>Cancelar</Button>
          <Button
            disabled={invite.isPending || !tripId || !emails.trim()}
            onClick={handleSend}
            style={{ background: "var(--terra)", color: "var(--arena)" }}
          >
            {invite.isPending ? "Enviando…" : "Enviar invitaciones"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

// ── User Row ──────────────────────────────────────────────────────────────────

function UserRow({
  user, isAdmin, onEdit, avatarColor, agencyName, showAgency,
}: {
  user: User; isAdmin: boolean; onEdit: (u: User) => void; avatarColor: string; agencyName?: string; showAgency?: boolean;
}) {
  const { toast } = useToast();
  const qc = useQueryClient();
  const updateStatus = useUpdateUser();

  const setStatus = (status: "approved" | "rejected") => {
    updateStatus.mutate(
      { userId: user.id, data: { status } },
      {
        onSuccess: () => {
          qc.invalidateQueries({ queryKey: ["/api/users"] });
          toast({ title: status === "approved" ? `${user.name} aprobado` : `${user.name} rechazado` });
        },
        onError: () => toast({ variant: "destructive", title: "Error al actualizar el estado" }),
      }
    );
  };

  return (
    <tr className="border-b border-border/60 hover:bg-[var(--duna)]/20 transition-colors group">
      <td className="px-5 py-3">
        <div className="flex items-center gap-2.5">
          <div
            className="w-7 h-7 rounded-full flex items-center justify-center text-[11px] font-medium shrink-0"
            style={{ background: avatarColor, color: "var(--arena)" }}
          >
            {user.name.charAt(0).toUpperCase()}
          </div>
          <span className="font-medium" style={{ color: "var(--noche)" }}>{user.name}</span>
        </div>
      </td>
      <td className="px-5 py-3 text-muted-foreground">{user.email}</td>
      <td className="px-5 py-3"><RoleBadge role={user.role} /></td>
      {showAgency && <td className="px-5 py-3"><AgencyBadge name={agencyName} /></td>}
      <td className="px-5 py-3"><StatusBadge user={user} /></td>
      <td className="px-5 py-3 text-muted-foreground">{fmt(user.createdAt)}</td>
      {isAdmin && (
        <td className="px-5 py-3">
          <div className="flex items-center gap-1">
            {user.status === "pending" && (
              <>
                <button
                  onClick={() => setStatus("approved")}
                  disabled={updateStatus.isPending}
                  className="p-1.5 rounded-[6px] hover:bg-[var(--green-light)] disabled:opacity-50"
                  title="Aprobar usuario"
                >
                  <Check className="w-3.5 h-3.5" style={{ color: "var(--green)" }} />
                </button>
                <button
                  onClick={() => setStatus("rejected")}
                  disabled={updateStatus.isPending}
                  className="p-1.5 rounded-[6px] hover:bg-[var(--red-light)] disabled:opacity-50"
                  title="Rechazar usuario"
                >
                  <X className="w-3.5 h-3.5" style={{ color: "var(--red)" }} />
                </button>
              </>
            )}
            <button
              onClick={() => onEdit(user)}
              className="opacity-0 group-hover:opacity-100 transition-opacity p-1.5 rounded-[6px] hover:bg-[var(--indigo-light)]"
              title="Editar usuario"
            >
              <Pencil className="w-3.5 h-3.5" style={{ color: "var(--indigo)" }} />
            </button>
          </div>
        </td>
      )}
    </tr>
  );
}

// ── Main Page ─────────────────────────────────────────────────────────────────

export default function Team() {
  const { data: users, isLoading } = useListUsers();
  const { user: me } = useAuth();
  const isAdmin = me?.role === "admin";
  const { data: agencies } = useListAgencies({ query: { queryKey: getListAgenciesQueryKey(), enabled: isAdmin } });
  const agencyNameById = useMemo(() => {
    const map = new Map<number, string>();
    agencies?.forEach(a => map.set(a.id, a.name));
    return map;
  }, [agencies]);

  const [createOpen, setCreateOpen] = useState(false);
  const [inviteOpen, setInviteOpen] = useState(false);
  const [editingUser, setEditingUser] = useState<User | null>(null);
  const [query, setQuery] = useState("");
  const [agencyFilter, setAgencyFilter] = useState("");

  const filtered = useMemo(() => {
    if (!users) return [];
    let list = users;
    const q = query.trim().toLowerCase();
    if (q) {
      list = list.filter(u => u.name.toLowerCase().includes(q) || u.email.toLowerCase().includes(q));
    }
    if (agencyFilter) {
      // "Personal de agencia" filtra por su campo directo agencyId; "Viajeros" no
      // pertenecen a una agencia, se filtran por con qué agencia han viajado
      // (agencyIds, relación histórica calculada en el backend) — no es el mismo campo.
      const aid = Number(agencyFilter);
      list = list.filter(u => u.role === "traveler" ? (u.agencyIds ?? []).includes(aid) : u.agencyId === aid);
    }
    return list;
  }, [users, query, agencyFilter]);

  const staff     = filtered.filter(u => u.role !== "traveler");
  const travelers = filtered.filter(u => u.role === "traveler");

  const baseHeaders = ["Nombre", "Email", "Rol"];
  const staffColHeaders = [...baseHeaders, ...(isAdmin ? ["Agencia"] : []), "Estado", "Alta", ...(isAdmin ? [""] : [])];
  const travelerColHeaders = [...baseHeaders, "Estado", "Alta", ...(isAdmin ? [""] : [])];

  return (
    <div className="p-6 max-w-5xl space-y-5">
      {/* Dialogs */}
      <CreateUserDialog open={createOpen} onClose={() => setCreateOpen(false)} />
      {editingUser && <EditUserDialog user={editingUser} onClose={() => setEditingUser(null)} />}
      <InviteDialog open={inviteOpen} onClose={() => setInviteOpen(false)} />

      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-medium" style={{ color: "var(--noche)" }}>Equipo</h1>
          <p className="text-sm text-muted-foreground mt-0.5">Gestiona los miembros de la agencia</p>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={() => setInviteOpen(true)}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-[8px] text-[13px] font-medium border transition-colors"
            style={{ borderColor: "var(--lg-border)", color: "var(--text-sec)", background: "white" }}
            onMouseOver={e => (e.currentTarget.style.background = "var(--arena)")}
            onMouseOut={e => (e.currentTarget.style.background = "white")}
          >
            <Mail className="w-4 h-4" /> Invitar viajeros
          </button>
          {isAdmin && (
            <button
              onClick={() => setCreateOpen(true)}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-[8px] text-[13px] font-medium transition-colors"
              style={{ background: "var(--terra)", color: "var(--arena)" }}
              onMouseOver={e => (e.currentTarget.style.background = "var(--ocre)")}
              onMouseOut={e => (e.currentTarget.style.background = "var(--terra)")}
            >
              <Plus className="w-4 h-4" /> Crear usuario
            </button>
          )}
        </div>
      </div>

      {/* Search bar + filtro de agencia (#178) */}
      <div className="flex items-center gap-2">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground pointer-events-none" />
          <input
            type="text"
            placeholder="Buscar por nombre o email…"
            value={query}
            onChange={e => setQuery(e.target.value)}
            className="w-full pl-9 pr-4 py-2 text-[13px] rounded-[8px] border border-border bg-white focus:outline-none focus:ring-2 focus:ring-[var(--indigo)]/20 focus:border-[var(--indigo)]"
            style={{ color: "var(--noche)" }}
          />
          {query && (
            <button
              onClick={() => setQuery("")}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground text-[11px]"
            >
              ✕
            </button>
          )}
        </div>
        {isAdmin && !!agencies?.length && (
          <Select value={agencyFilter || "all"} onValueChange={v => setAgencyFilter(v === "all" ? "" : v)}>
            <SelectTrigger className="h-9 w-44 shrink-0"><SelectValue placeholder="Agencia" /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Todas las agencias</SelectItem>
              {agencies.map(a => <SelectItem key={a.id} value={String(a.id)}>{a.name}</SelectItem>)}
            </SelectContent>
          </Select>
        )}
      </div>

      {/* Staff table */}
      <div className="bg-card border border-border rounded-[14px] shadow-sm overflow-hidden">
        <div className="px-5 py-3 border-b border-border flex items-center justify-between">
          <span className="text-[13px] font-medium" style={{ color: "var(--noche)" }}>
            Personal de agencia <span className="text-muted-foreground font-normal">({staff.length})</span>
          </span>
        </div>
        {isLoading ? (
          <div className="p-8 text-center text-sm text-muted-foreground">Cargando…</div>
        ) : !staff.length ? (
          <div className="p-8 text-center text-sm text-muted-foreground">No hay personal registrado</div>
        ) : (
          <table className="w-full text-[13px]">
            <thead>
              <tr>
                {staffColHeaders.map((h, i) => (
                  <th
                    key={`${h}-${i}`}
                    className="text-left px-5 py-2.5 text-[11px] font-medium uppercase tracking-wider border-b border-border"
                    style={{ color: "var(--text-ter)", background: "var(--arena)" }}
                  >{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {staff.map(u => (
                <UserRow
                  key={u.id} user={u} isAdmin={isAdmin} onEdit={setEditingUser} avatarColor="var(--indigo)"
                  showAgency={isAdmin} agencyName={u.agencyId ? agencyNameById.get(u.agencyId) : undefined}
                />
              ))}
            </tbody>
          </table>
        )}
      </div>

      {/* Travelers table */}
      <div className="bg-card border border-border rounded-[14px] shadow-sm overflow-hidden">
        <div className="px-5 py-3 border-b border-border">
          <span className="text-[13px] font-medium" style={{ color: "var(--noche)" }}>
            Viajeros <span className="text-muted-foreground font-normal">({travelers.length})</span>
          </span>
        </div>
        {isLoading ? (
          <div className="p-8 text-center text-sm text-muted-foreground">Cargando…</div>
        ) : !travelers.length ? (
          <div className="p-8 text-center text-sm text-muted-foreground">
            Aún no hay viajeros.{" "}
            <button className="font-medium hover:underline" style={{ color: "var(--terra)" }} onClick={() => setInviteOpen(true)}>
              Invita a los primeros
            </button>
          </div>
        ) : (
          <table className="w-full text-[13px]">
            <thead>
              <tr>
                {travelerColHeaders.map((h, i) => (
                  <th
                    key={`${h}-${i}`}
                    className="text-left px-5 py-2.5 text-[11px] font-medium uppercase tracking-wider border-b border-border"
                    style={{ color: "var(--text-ter)", background: "var(--arena)" }}
                  >{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {travelers.map(u => (
                <UserRow key={u.id} user={u} isAdmin={isAdmin} onEdit={setEditingUser} avatarColor="var(--terra)" />
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
