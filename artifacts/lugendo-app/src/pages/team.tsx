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
import { BoAvatar, BoEmpty, BoError, BoHeader, BoLoading, BoPage, BoRowMenu, BoRowTitle, BoSearch, BoSegmented, BoTable } from "@/components/back-office";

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
              ? <Check className="w-4 h-4 shrink-0 text-green-600" />
              : <X     className="w-4 h-4 shrink-0 text-muted-foreground/60" />}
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
    return <EstadoBadge tone="amber" label="Pendiente" />;
  }
  if (user.status === "rejected") {
    return <EstadoBadge tone="red" label="Rechazado" />;
  }
  return <ActiveBadge active={user.active} />;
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
            Añadir persona
          </DialogTitle>
        </DialogHeader>

        <div className="space-y-3 py-1">
          {/* Name + Last name */}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="text-[14px] font-medium block mb-1.5">Nombre *</label>
              <Input
                placeholder="Ana"
                value={form.firstName}
                onChange={e => { set({ firstName: e.target.value }); setErrors(er => ({ ...er, firstName: undefined })); }}
                autoFocus
              />
              {errors.firstName && <p className="text-[14px] text-destructive mt-1">{errors.firstName}</p>}
            </div>
            <div>
              <label className="text-[14px] font-medium block mb-1.5">Apellidos *</label>
              <Input
                placeholder="García López"
                value={form.lastName}
                onChange={e => { set({ lastName: e.target.value }); setErrors(er => ({ ...er, lastName: undefined })); }}
              />
              {errors.lastName && <p className="text-[14px] text-destructive mt-1">{errors.lastName}</p>}
            </div>
          </div>

          {/* Email + Role */}
          <div className="grid grid-cols-2 gap-3">
            <div className="col-span-2 sm:col-span-1">
              <label className="text-[14px] font-medium block mb-1.5">Email *</label>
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
              {errors.email && <p className="text-[14px] text-destructive mt-1">{errors.email}</p>}
            </div>
            <div className="col-span-2 sm:col-span-1">
              <label className="text-[14px] font-medium block mb-1.5">Rol *</label>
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
              <label className="text-[14px] font-medium block mb-1.5">Agencia *</label>
              <Select value={form.agencyId ? String(form.agencyId) : ""} onValueChange={v => { set({ agencyId: Number(v) }); setErrors(er => ({ ...er, agencyId: undefined })); }}>
                <SelectTrigger><SelectValue placeholder="Selecciona una agencia" /></SelectTrigger>
                <SelectContent>
                  {agencies?.map(a => (
                    <SelectItem key={a.id} value={String(a.id)}>{a.name}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
              {errors.agencyId && <p className="text-[14px] text-destructive mt-1">{errors.agencyId}</p>}
            </div>
          )}

          {/* Password */}
          <div>
            <div className="flex items-center gap-1.5 mb-1.5">
              <label className="text-[14px] font-medium">Contraseña *</label>
              <Popover>
                <PopoverTrigger asChild>
                  <button type="button" className="text-muted-foreground hover:text-foreground">
                    <HelpCircle className="w-4 h-4" />
                  </button>
                </PopoverTrigger>
                <PopoverContent className="w-64 p-3" side="right">
                  <p className="text-[14px] font-medium mb-2">Requisitos</p>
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
            {errors.password && <p className="text-[14px] text-destructive mt-1">{errors.password}</p>}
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
            <label className="text-[14px] font-medium block mb-1.5">Repetir contraseña *</label>
            <Input
              type="password"
              autoComplete="new-password"
              placeholder="••••••••"
              value={form.confirm}
              onChange={e => { set({ confirm: e.target.value }); setErrors(er => ({ ...er, confirm: undefined })); }}
            />
            {form.confirm && !passwordsMatch && (
              <p className="text-[14px] text-destructive mt-1">Las contraseñas no coinciden</p>
            )}
            {form.confirm && passwordsMatch && form.confirm.length > 0 && (
              <p className="text-[14px] mt-1 flex items-center gap-1" style={{ color: "var(--green)" }}>
                <Check className="w-4 h-4" /> Las contraseñas coinciden
              </p>
            )}
          </div>
        </div>

        <DialogFooter className="pt-2">
          <Button variant="secondary" onClick={handleClose}>Cancelar</Button>
          <Button
            disabled={!canSubmit}
            onClick={handleSubmit}
          >
            {createUser.isPending ? "Añadiendo…" : "Añadir persona"}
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
            Editar usuario
          </DialogTitle>
        </DialogHeader>

        <div className="space-y-3 py-1">
          {/* Nombre + Apellidos */}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="text-[14px] font-medium block mb-1.5">Nombre *</label>
              <Input
                placeholder="Ana"
                value={form.firstName}
                autoFocus
                onChange={e => { set({ firstName: e.target.value }); setErrors(er => ({ ...er, firstName: undefined })); }}
              />
              {errors.firstName && <p className="text-[14px] text-destructive mt-1">{errors.firstName}</p>}
            </div>
            <div>
              <label className="text-[14px] font-medium block mb-1.5">Apellidos *</label>
              <Input
                placeholder="García López"
                value={form.lastName}
                onChange={e => { set({ lastName: e.target.value }); setErrors(er => ({ ...er, lastName: undefined })); }}
              />
              {errors.lastName && <p className="text-[14px] text-destructive mt-1">{errors.lastName}</p>}
            </div>
          </div>

          {/* Email + Rol */}
          <div className="grid grid-cols-2 gap-3">
            <div className="col-span-2 sm:col-span-1">
              <label className="text-[14px] font-medium block mb-1.5">Email *</label>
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
              {errors.email && <p className="text-[14px] text-destructive mt-1">{errors.email}</p>}
            </div>
            <div className="col-span-2 sm:col-span-1">
              <label className="text-[14px] font-medium block mb-1.5">Rol</label>
              <Select value={form.role} onValueChange={v => set({ role: v as UserRole })} disabled={isSelf}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  {ROLE_OPTIONS.map(o => (
                    <SelectItem key={o.value} value={o.value}>{o.label}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
              {isSelf && <p className="text-[14px] text-muted-foreground mt-1">No puedes cambiar tu propio rol</p>}
            </div>
          </div>

          {/* Agencia */}
          {form.role !== "traveler" && (
            <div>
              <label className="text-[14px] font-medium block mb-1.5">Agencia</label>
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
            <label className="text-[14px] font-medium block mb-1.5">Estado</label>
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
              <label className="text-[14px] font-medium">
                Nueva contraseña
              </label>
              <span className="text-[14px] text-muted-foreground">(dejar vacío para no cambiar)</span>
              {changingPwd && (
                <Popover>
                  <PopoverTrigger asChild>
                    <button type="button" className="text-muted-foreground hover:text-foreground">
                      <HelpCircle className="w-4 h-4" />
                    </button>
                  </PopoverTrigger>
                  <PopoverContent className="w-64 p-3" side="right">
                    <p className="text-[14px] font-medium mb-2">Requisitos</p>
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
            {errors.password && <p className="text-[14px] text-destructive mt-1">{errors.password}</p>}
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
              <label className="text-[14px] font-medium block mb-1.5">Repetir contraseña *</label>
              <Input
                type="password"
                autoComplete="new-password"
                placeholder="••••••••"
                value={form.confirm}
                onChange={e => { set({ confirm: e.target.value }); setErrors(er => ({ ...er, confirm: undefined })); }}
              />
              {form.confirm && !passwordsMatch && (
                <p className="text-[14px] text-destructive mt-1">Las contraseñas no coinciden</p>
              )}
              {form.confirm && passwordsMatch && (
                <p className="text-[14px] mt-1 flex items-center gap-1" style={{ color: "var(--green)" }}>
                  <Check className="w-4 h-4" /> Las contraseñas coinciden
                </p>
              )}
            </div>
          )}
        </div>

        <DialogFooter className="pt-2">
          <Button variant="secondary" onClick={onClose}>Cancelar</Button>
          <Button
            disabled={!canSave}
            onClick={handleSave}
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
            Invitar viajeros
          </DialogTitle>
        </DialogHeader>

        <div className="space-y-4 py-1">
          <div>
            <label className="text-[14px] font-medium block mb-1.5">Viaje *</label>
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
            <label className="text-[14px] font-medium block mb-1.5">Emails de los viajeros *</label>
            <Textarea
              placeholder={"ana@ejemplo.com\ncarlo@ejemplo.com"}
              rows={4}
              value={emails}
              onChange={e => setEmails(e.target.value)}
            />
            <p className="text-[14px] text-muted-foreground mt-1">Un email por línea o separados por coma</p>
          </div>
        </div>

        <DialogFooter className="pt-2">
          <Button variant="secondary" onClick={onClose}>Cancelar</Button>
          <Button
            disabled={invite.isPending || !tripId || !emails.trim()}
            onClick={handleSend}
          >
            {invite.isPending ? "Enviando…" : "Enviar invitaciones"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

// ── Tabla de personas ─────────────────────────────────────────────────────────

function PeopleTable({ label, people, isAdmin, meId, agencyNameById, onEdit }: {
  label: string; people: User[]; isAdmin: boolean; meId?: number; agencyNameById?: Map<number, string>; onEdit: (u: User) => void;
}) {
  return (
    <BoTable label={label} minWidth={agencyNameById ? 820 : 640} columns={["Persona", "Rol", ...(agencyNameById ? ["Agencia"] : []), "Estado", "Alta", ...(isAdmin ? [""] : [])]}>
      {people.map(u => (
        <tr key={u.id}>
          <th scope="row" className="min-w-[230px]">
            <BoRowTitle title={u.name} sub={u.id === meId ? `${u.email} · Tú` : u.email} media={<BoAvatar name={u.name} strong={u.id === meId} />} />
          </th>
          <td>{roleLabel[u.role] ?? u.role}</td>
          {agencyNameById && <td>{(u.agencyId && agencyNameById.get(u.agencyId)) || "Sin agencia"}</td>}
          <td><StatusBadge user={u} /></td>
          <td className="whitespace-nowrap">{fmt(u.createdAt)}</td>
          {isAdmin && <td className="text-right"><BoRowMenu name={u.name} items={[{ label: "Editar", icon: Pencil, onSelect: () => onEdit(u) }]} /></td>}
        </tr>
      ))}
    </BoTable>
  );
}

/** Solicitud de acceso: es lo único urgente de esta página, así que va arriba y con sus dos respuestas. */
function PendingRequest({ user, agencyName }: { user: User; agencyName?: string }) {
  const { toast } = useToast();
  const qc = useQueryClient();
  const updateStatus = useUpdateUser();

  const setStatus = (status: "approved" | "rejected") => {
    updateStatus.mutate(
      { userId: user.id, data: { status } },
      {
        onSuccess: () => {
          qc.invalidateQueries({ queryKey: ["/api/users"] });
          toast({ title: status === "approved" ? `${user.name}: solicitud aprobada` : `${user.name}: solicitud rechazada` });
        },
        onError: () => toast({ variant: "destructive", title: "Error al actualizar el estado" }),
      }
    );
  };

  return (
    <li className="flex flex-wrap items-center gap-3.5 p-[18px] rounded-[18px] bg-card border-2" style={{ borderColor: "var(--duna)" }}>
      <BoAvatar name={user.name} size={42} />
      <div className="flex-1 basis-[220px] min-w-0">
        <p className="font-medium">{user.name} quiere entrar como {roleLabel[user.role]?.toLowerCase() ?? user.role}{agencyName ? ` en ${agencyName}` : ""}</p>
        <p className="text-[14px] leading-[19px] text-muted-foreground break-words">{user.email} · {fmt(user.createdAt)}</p>
      </div>
      <Button variant="secondary" disabled={updateStatus.isPending} onClick={() => setStatus("rejected")}>Rechazar</Button>
      <Button disabled={updateStatus.isPending} onClick={() => setStatus("approved")}>Aprobar</Button>
    </li>
  );
}

// ── Main Page ─────────────────────────────────────────────────────────────────

export default function Team() {
  const { data: users, isLoading, isError, refetch } = useListUsers();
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
  const [tab, setTab] = useState<"staff" | "travelers">("staff");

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

  const waiting = isAdmin ? (users ?? []).filter(u => u.status === "pending") : [];
  const shown = tab === "staff" ? staff : travelers;

  return (
    <BoPage>
      <CreateUserDialog open={createOpen} onClose={() => setCreateOpen(false)} />
      {editingUser && <EditUserDialog user={editingUser} onClose={() => setEditingUser(null)} />}
      <InviteDialog open={inviteOpen} onClose={() => setInviteOpen(false)} />

      <BoHeader title="Equipo" actions={<>
        <Button variant={isAdmin ? "secondary" : "default"} onClick={() => setInviteOpen(true)}><Mail /> Invitar viajeros</Button>
        {isAdmin && <Button onClick={() => setCreateOpen(true)}><Plus /> Añadir persona</Button>}
      </>} />

      {waiting.length > 0 && (
        <ul aria-label="Solicitudes de acceso" className="space-y-2.5">
          {waiting.map(u => <PendingRequest key={u.id} user={u} agencyName={u.agencyId ? agencyNameById.get(u.agencyId) : undefined} />)}
        </ul>
      )}

      <div className="flex flex-wrap items-center gap-2.5">
        <BoSegmented label="Personas que se muestran" value={tab} onChange={setTab}
          options={[{ value: "staff", label: `Personal · ${staff.length}` }, { value: "travelers", label: `Viajeros · ${travelers.length}` }]} />
        <BoSearch label="Buscar por nombre o email" value={query} onChange={setQuery} />
        {isAdmin && !!agencies?.length && (
          <Select value={agencyFilter || "all"} onValueChange={v => setAgencyFilter(v === "all" ? "" : v)}>
            <SelectTrigger aria-label="Filtrar por agencia" className="w-auto min-w-[172px] rounded-full bg-card px-4"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Todas las agencias</SelectItem>
              {agencies.map(a => <SelectItem key={a.id} value={String(a.id)}>{a.name}</SelectItem>)}
            </SelectContent>
          </Select>
        )}
      </div>

      {isLoading ? <BoLoading label="Cargando personas" /> : isError ? <BoError onRetry={() => refetch()} /> : shown.length ? (
        <PeopleTable
          label={tab === "staff" ? "Personal de agencia" : "Viajeros"} people={shown} isAdmin={isAdmin} meId={me?.id}
          agencyNameById={isAdmin && tab === "staff" ? agencyNameById : undefined} onEdit={setEditingUser}
        />
      ) : query || agencyFilter ? (
        <BoEmpty title="Nadie coincide" action={<Button variant="secondary" onClick={() => { setQuery(""); setAgencyFilter(""); }}>Quitar filtros</Button>} />
      ) : tab === "travelers" ? (
        <BoEmpty icon={Mail} title="Aún no hay viajeros" action={<Button onClick={() => setInviteOpen(true)}>Invitar a los primeros</Button>}>
          Aparecerán aquí cuando acepten la invitación a un viaje.
        </BoEmpty>
      ) : (
        <BoEmpty icon={UserPlus} title="Aún no hay nadie en el equipo" />
      )}
    </BoPage>
  );
}
