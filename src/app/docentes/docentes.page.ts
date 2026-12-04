import { recibirEtiquetasGrupos, nombreGrupoOriginal, nombresGruposOriginales } from '../shared/grupos-originales';
import { SiteFooterComponent } from '../shared/site-footer/site-footer.component';
import { Component, OnInit, ChangeDetectorRef, DestroyRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { HttpClient, HttpHeaders } from '@angular/common/http';
import { RouterLink } from '@angular/router';
import { Capacitor } from '@capacitor/core';
import { timeout } from 'rxjs';
import { IonHeader, IonToolbar, IonTitle, IonContent, IonButton, IonItem, IonInput, IonSelect, IonSelectOption } from '@ionic/angular';

interface Area { id_area: number; nombre_area: string; nombre_edificio: string; }
interface Docente { id_docente: number; nombres: string; apellido_paterno: string; apellido_materno: string; correo_contacto: string; telefono: string; correo_acceso: string; nombre_area: string; activo: number; contratos_vigentes?: {tipo_docente:string; rol:string; horas_contratadas:number; nombre_area:string}[]; grupos_asignados?: string[]; }

@Component({
  selector: 'app-docentes', templateUrl: './docentes.page.html',
  styleUrls: ['./docentes.page.scss'], standalone: true,
  imports: [SiteFooterComponent, CommonModule, FormsModule, RouterLink, IonHeader, IonToolbar, IonTitle,
    IonContent, IonButton, IonItem, IonInput, IonSelect, IonSelectOption]
})
export class DocentesPage implements OnInit {
  readonly nombreGrupoOriginal = nombreGrupoOriginal;
  readonly nombresGruposOriginales = nombresGruposOriginales;
  areas: Area[] = [];
  docentes: Docente[] = [];
  busqueda = '';

  private normalizar(valor: unknown): string {
    return String(valor ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
  }

  get docentesFiltrados(): Docente[] {
    const terminos = this.normalizar(this.busqueda).split(/\s+/).filter(Boolean);
    if (!terminos.length) return this.docentes;
    return this.docentes.filter(d => {
      const texto = this.normalizar([d.nombres, d.apellido_paterno, d.apellido_materno,
        d.correo_acceso, d.correo_contacto, d.nombre_area].join(' '));
      return terminos.every(t => texto.includes(t));
    });
  }

  guardando = false;
  cargando = false;
  mensaje = '';
  error = '';
  errorCarga = '';
  private consulta = 0;

  form = { nombre: '', segundo_nombre: '', apellido_paterno: '', apellido_materno: '', correo: '', contrasena: '', correo_contacto: '', telefono: '', tipo_docente: 'BASE', fk_area: 0, fecha_inicio: '', fecha_fin: '', horas_contratadas: 40, domicilio: false, calle: '', numero_exterior: '', numero_interior: '', colonia: '', codigo_postal: '', ciudad: '', municipio: '', estado: '', pais: 'México' };

  constructor(private http: HttpClient, private cdr: ChangeDetectorRef, private destroyRef: DestroyRef) {}
  ngOnInit(): void { this.cargar(); }
  private primeraEntrada = true;
  ionViewWillEnter(): void { if(this.primeraEntrada){this.primeraEntrada=false;return;} this.cargar(); }

  private refrescar(): void {
    // Las llamadas HTTP son asíncronas. Angular 22 puede trabajar sin Zone.js.
    this.cdr.markForCheck();
    queueMicrotask(() => { if (!this.destroyRef.destroyed) this.cdr.detectChanges(); });
  }

  private url(): string {
    const s = sessionStorage.getItem('ambar_servidor') ||
      (Capacitor.getPlatform() === 'android' ? '10.0.2.2' : 'localhost');
    return `http://${s.trim()}/api_ionic/registro.php`;
  }

  private headers(): HttpHeaders {
    let t = '';
    try { t = JSON.parse(sessionStorage.getItem('ambar_sesion') || '{}').token || ''; }
    catch { /* sesion no disponible */ }
    return new HttpHeaders({ Authorization: `Bearer ${t}` });
  }

  private fallo(e: any): string {
    if (e?.name === 'TimeoutError') return 'La consulta tardó demasiado. Intenta actualizar la consulta.';
    if (e?.status === 401 || e?.status === 403) return 'La sesión caducó o no tiene permisos. Cierra sesión y vuelve a iniciar.';
    if (e?.status === 0) return 'No se pudo comunicar con PHP. Revisa el campo Servidor y que Apache esté encendido.';
    return e?.error?.mensaje || 'No se pudo consultar el servidor.';
  }

  cargar(): void {
    const actual = ++this.consulta;
    this.cargando = true;
    this.errorCarga = '';
    this.refrescar();

    this.http.post<any>(this.url(), { accion: 'listarAreas' }, { headers: this.headers() })
      .pipe(timeout(12000)).subscribe({
        next: r => {recibirEtiquetasGrupos(r);
          if (actual !== this.consulta) return;
          if (r?.status === 'success') this.areas = Array.isArray(r.areas) ? r.areas : [];
          else this.errorCarga = r?.mensaje || 'No se pudieron consultar áreas académicas.';
          this.refrescar();
        },
        error: e => {
          if (actual !== this.consulta) return;
          this.errorCarga = this.fallo(e);
          this.refrescar();
        }
      });

    this.http.post<any>(this.url(), { accion: 'listarDocentes' }, { headers: this.headers() })
      .pipe(timeout(12000)).subscribe({
        next: r => {recibirEtiquetasGrupos(r);
          if (actual !== this.consulta) return;
          this.cargando = false;
          if (r?.status === 'success') this.docentes = Array.isArray(r.docentes) ? r.docentes : [];
          else this.errorCarga = r?.mensaje || 'No se pudieron consultar docentes.';
          this.refrescar();
        },
        error: e => {
          if (actual !== this.consulta) return;
          this.cargando = false;
          this.errorCarga = this.fallo(e);
          this.refrescar();
        }
      });
  }

  sugerirHoras(): void { this.form.horas_contratadas = this.form.tipo_docente === 'BASE' ? 40 : this.form.tipo_docente === 'INTERINATO' ? 32 : 16; }

  guardar(): void {
    if (this.guardando) return;
    this.error = ''; this.mensaje = '';
    const f = this.form;
    if (!f.nombre.trim() || !f.apellido_paterno.trim() || !f.apellido_materno.trim() ||
        f.nombre.trim().length > 100 || f.segundo_nombre.trim().length > 100 || f.apellido_paterno.trim().length > 70 || f.apellido_materno.trim().length > 70) {
      this.error = 'Completa nombres y apellidos válidos.'; return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(f.correo.trim()) || f.correo.trim().length > 191 ||
        f.contrasena.length < 8 || f.contrasena.length > 72 || !f.contrasena.trim() ||
        !this.areas.some(a => Number(a.id_area) === Number(f.fk_area)) || !['BASE', 'INTERINATO', 'HONORARIOS'].includes(f.tipo_docente)) {
      this.error = 'Selecciona un área válida, correo y contraseña de 8 a 72 caracteres.'; return;
    }
    if ((f.correo_contacto.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(f.correo_contacto.trim())) ||
        !/^[0-9+()\s-]{0,20}$/.test(f.telefono.trim())) {
      this.error = 'El correo o teléfono de contacto no tiene un formato válido.'; return;
    }
    if (!f.fecha_inicio || (f.fecha_fin && f.fecha_fin < f.fecha_inicio) || !Number.isInteger(Number(f.horas_contratadas)) || Number(f.horas_contratadas) < 1 || Number(f.horas_contratadas) > 80) { this.error = 'Completa las fechas y horas del contrato (1 a 80).'; return; }
    if (f.domicilio && ![f.telefono,f.correo_contacto,f.calle,f.numero_exterior,f.colonia,f.codigo_postal,f.ciudad,f.municipio,f.estado,f.pais].every(v => v.trim())) { this.error = 'Completa los datos de contacto y domicilio, o desmarca el domicilio.'; return; }
    this.guardando = true;
    this.refrescar();
    this.http.post<any>(this.url(), { accion: 'registrarDocente', ...f, fk_area: Number(f.fk_area) }, { headers: this.headers() })
      .pipe(timeout(15000)).subscribe({
        next: r => {recibirEtiquetasGrupos(r);
          this.guardando = false;
          if (r?.status === 'success') {
            this.mensaje = (r.mensaje || 'Docente registrado.') + (r.id_docente ? ' Número de docente: ' + r.id_docente + '.' : '');
            if (r.docente) this.docentes = [r.docente, ...this.docentes.filter(x => Number(x.id_docente) !== Number(r.docente.id_docente))];
            this.form = { nombre: '', segundo_nombre: '', apellido_paterno: '', apellido_materno: '', correo: '', contrasena: '', correo_contacto: '', telefono: '', tipo_docente: 'BASE', fk_area: 0, fecha_inicio: '', fecha_fin: '', horas_contratadas: 40, domicilio: false, calle: '', numero_exterior: '', numero_interior: '', colonia: '', codigo_postal: '', ciudad: '', municipio: '', estado: '', pais: 'México' };
            this.cargar();
          } else this.error = r?.mensaje || 'No se pudo registrar.';
          this.refrescar();
        },
        error: e => { this.guardando = false; this.error = this.fallo(e); this.refrescar(); }
      });
  }
}
