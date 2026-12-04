import { recibirEtiquetasGrupos, nombreGrupoOriginal, nombresGruposOriginales } from '../shared/grupos-originales';
import { SiteFooterComponent } from '../shared/site-footer/site-footer.component';
// TecPlus - Portal de acceso, administración y docente
// Incluye Mis grupos, Mis horarios y Alumnos relacionados académicamente.
import { Component, ChangeDetectorRef, OnInit, ViewChild } from '@angular/core';
import { HttpClient, HttpClientModule, HttpHeaders } from '@angular/common/http';
import {
  ToastController, IonHeader, IonToolbar,
  IonContent, IonItem, IonInput, IonButton
} from '@ionic/angular';
import { RouterLink } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { CommonModule } from '@angular/common';
import { Capacitor } from '@capacitor/core';
import { timeout } from 'rxjs';
import { construirVistaKardex, VistaDeKardex, estadoNotaFinal } from '../academico/kardex.utils';
import { construirAgendaSemanal, elegirHorarioEstudiantil, DiaDeAgenda, HorarioReferencia } from '../academico/horario.utils';
import { construirCalendarioSemanal, construirDetalleCalificaciones, CalendarioSemanalVisual, DetalleMateriaCalificada, MateriaReferenciaSinNota } from '../academico/vistas-estudiante.utils';

type RolUsuario = 'administrador' | 'docente' | 'alumno' | null;

interface GrupoDocente {
  id_grupo: string;
  capacidad: number;
  estatus: string;
  id_materia: number;
  nombre_materia: string;
  semestre: number;
  creditos: number;
  nombre_reticula: string;
  nombre_carrera: string;
}

interface HorarioDocente {
  id_horario: number;
  dia_semana: string;
  hora_inicio: string;
  hora_fin: string;
  id_grupo: string;
  estatus: string;
  id_materia: number;
  nombre_materia: string;
  semestre: number;
  id_salon: number;
  tipo_salon: string;
  piso: number;
  nombre_edificio: string;
  nombre_carrera: string;
}

interface AlumnoRelacionado {
  puede_calificar?: boolean;
  tipo_curso?: string;
  motivo_captura?: string;
  id_grupo: string;
  id_materia: number;
  nombre_materia: string;
  semestre_materia: number;
  n_control: string;
  nombres: string;
  apellido_paterno: string;
  apellido_materno: string;
  nombre_alumno: string;
  semestre_actual: number;
  estatus_alumno: string;
  nombre_carrera: string;
  nombre_reticula: string;
}

interface CalificacionDocente {
  id_kardex: number | null;
  puede_editar: boolean;
  id_grupo: string;
  n_control: string;
  nombre_alumno: string;
  nombre_materia: string;
  calificacion: number | null;
  tipo_calificacion: string;
  periodo: string;
  fecha_registro: string;
}

interface RespuestaCalificaciones {
  status: string;
  mensaje?: string;
  calificaciones?: CalificacionDocente[];
  periodo_actual?: string;
  total?: number;
}

interface RespuestaGrupos {
  status: string;
  mensaje?: string;
  grupos?: GrupoDocente[];
  total?: number;
}

interface RespuestaHorarios {
  status: string;
  mensaje?: string;
  horarios?: HorarioDocente[];
  total?: number;
}

interface RespuestaAlumnos {
  status: string;
  mensaje?: string;
  alumnos?: AlumnoRelacionado[];
  total?: number;
  criterio?: string;
  son_inscripciones_confirmadas?: boolean;
}

interface PerfilEstudiante {
  n_control: string;
  nombres: string;
  apellido_paterno: string;
  apellido_materno: string;
  nombre_carrera: string;
  nombre_reticula: string;
  semestre_actual: number;
  estatus: string;
  fecha_ingreso: string;
}
interface NotaEstudiante {
  id_kardex: number;
  id_materia: number;
  nombre_materia: string;
  calificacion: number;
  tipo_calificacion: string;
  periodo: string;
  fecha_registro: string;
  creditos: number;
  semestre?: number;
  id_grupo?: string;
  nombre_docente?: string;
}
interface MateriaPlan { id_materia:number; nombre_materia:string; semestre:number; creditos:number; }
interface RespuestaMiExpediente {status:string; mensaje?:string; perfil?:PerfilEstudiante; kardex?:NotaEstudiante[]; plan_estudios?:MateriaPlan[]; horarios_referencia?:HorarioReferencia[]; horarios_kardex?:HorarioReferencia[]; horarios_inscritos?:HorarioReferencia[];}

interface OpcionCarga { id_grupo:string; id_materia:number; nombre_materia:string; semestre:number; capacidad:number; inscritos:number; motivo_bloqueo:string; }
interface SolicitudCarga { id_solicitud:number; fk_grupo:string; nombre_materia:string; periodo:string; estado:string; }

@Component({
  selector: 'app-home',
  templateUrl: 'home.page.html',
  styleUrls: ['home.page.scss'],
  standalone: true,
  imports: [SiteFooterComponent, 
    FormsModule, CommonModule, HttpClientModule, IonHeader, IonToolbar,
    IonContent, IonItem, IonInput, IonButton, RouterLink
  ]
})
export class HomePage implements OnInit {
  readonly nombreGrupoOriginal = nombreGrupoOriginal;
  readonly nombresGruposOriginales = nombresGruposOriginales;
  camposContacto = [
    {clave:'telefono',nombre:'Teléfono',max:20,tipo:'tel'},
    {clave:'correo_personal',nombre:'Correo personal',max:100,tipo:'email'},
    {clave:'calle',nombre:'Calle',max:120,tipo:'text'},
    {clave:'numero_exterior',nombre:'Número exterior',max:20,tipo:'text'},
    {clave:'numero_interior',nombre:'Número interior',max:20,tipo:'text'},
    {clave:'colonia',nombre:'Colonia',max:100,tipo:'text'},
    {clave:'codigo_postal',nombre:'Código postal',max:10,tipo:'text'},
    {clave:'ciudad',nombre:'Ciudad',max:100,tipo:'text'},
    {clave:'municipio',nombre:'Municipio',max:100,tipo:'text'},
    {clave:'estado',nombre:'Estado',max:100,tipo:'text'},
    {clave:'pais',nombre:'País',max:100,tipo:'text'}
  ];
  contacto: Record<string,string> = {};
  contactoAbierto=false; contactoCargado=false; contactoOcupado=false; mensajeContacto=''; errorContacto='';
  get contactoValido():boolean {return this.contactoCargado && this.camposContacto.every(c=>c.clave==='numero_interior'||!!this.contacto[c.clave]?.trim());}
  private limpiarContacto():void {this.contacto={};this.contactoAbierto=false;this.contactoCargado=false;this.contactoOcupado=false;this.mensajeContacto='';this.errorContacto='';}
  abrirContacto():void {
    if(this.contactoOcupado)return;
    if(this.contactoAbierto){this.limpiarContacto();return;}
    this.contactoAbierto=true;this.consultarContacto();
  }
  consultarContacto():void {this.operarContacto(false);}
  guardarContacto():void {if(this.contactoValido)this.operarContacto(true);}
  private operarContacto(guardar:boolean):void {
    const token=this.obtenerToken(),rol=this.rolActual;
    if(!token||!this.sesionIniciada||this.contactoOcupado||(rol!=='alumno'&&rol!=='docente'))return;
    if(!guardar)this.contactoCargado=false;
    this.contactoOcupado=true;this.mensajeContacto='';this.errorContacto='';
    const accion=(guardar?'guardarMiContacto':'consultarMiContacto')+(rol==='alumno'?'Alumno':'Docente');
    const body=guardar?{accion,contacto:Object.fromEntries(this.camposContacto.map(c=>[c.clave,this.contacto[c.clave]||'']))}:{accion};
    const vigente=()=>this.sesionIniciada&&this.rolActual===rol&&this.obtenerToken()===token;
    this.http.post<any>(this.urlRegistro(),body,{headers:this.encabezados(token)}).pipe(timeout(15000)).subscribe({
      next:r=>{recibirEtiquetasGrupos(r);if(!vigente())return;this.contactoOcupado=false;if(r?.status!=='success'){this.errorContacto=r?.mensaje||'No se pudo completar la operación.';return;}this.contacto=Object.fromEntries(this.camposContacto.map(c=>[c.clave,String(r.contacto?.[c.clave]??'')]));this.contactoCargado=true;if(guardar)this.mensajeContacto='Datos de contacto actualizados.';this.cdr.markForCheck();},
      error:e=>{if(!vigente())return;this.contactoOcupado=false;this.errorContacto=e?.error?.mensaje||'No se pudo consultar o guardar el contacto. Intenta nuevamente.';this.cdr.markForCheck();}
    });
  }
  @ViewChild(IonContent) private contenido!: IonContent;
  sesionIniciada = false;
  validandoSesion = false;
  errorInicioSesion = '';
  rolActual: RolUsuario = null;
  nombreActual = '';
  cargando = false;
  usuario = { correo: '', contra: '' };
  activacionAbierta=false;
  activando=false;mensajeActivacion='';errorActivacion='';
  formularioActivacion={identificador:'',codigo:'',nombre:'',segundo_nombre:'',apellido_paterno:'',apellido_materno:'',fecha_nacimiento:'',telefono:'',correo_personal:'',calle:'',numero_exterior:'',numero_interior:'',colonia:'',codigo_postal:'',ciudad:'',municipio:'',estado:'',pais:'México',contrasena:'',confirmacion:''};
  activarAcceso():void {
    const f=this.formularioActivacion;
    this.errorActivacion='';this.mensajeActivacion='';
    if(!f.identificador.trim()||!f.codigo.trim()||!f.nombre.trim()||!f.apellido_paterno.trim()||!f.apellido_materno.trim()||f.contrasena.length<10||f.contrasena!==f.confirmacion||!f.telefono.trim()||!f.correo_personal.trim()||!f.calle.trim()||!f.numero_exterior.trim()||!f.colonia.trim()||!f.codigo_postal.trim()||!f.ciudad.trim()||!f.municipio.trim()||!f.estado.trim()||!f.pais.trim()){
      this.errorActivacion='Completa los campos obligatorios de identidad, contacto y domicilio, además de una contraseña de 10 caracteres que coincida con su confirmación.';return;
    }
    if(!f.identificador.includes('@')){
      const fecha=f.fecha_nacimiento;
      const m=/^(\d{4})-(\d{2})-(\d{2})$/.exec(fecha);
      const hoy=new Date();
      const edad=m ? hoy.getFullYear()-Number(m[1]) - ((hoy.getMonth()+1<Number(m[2])||(hoy.getMonth()+1===Number(m[2])&&hoy.getDate()<Number(m[3])))?1:0) : -1;
      const fechaValida=!!m && (()=>{const d=new Date(Date.UTC(Number(m[1]),Number(m[2])-1,Number(m[3])));return d.getUTCFullYear()===Number(m[1])&&d.getUTCMonth()+1===Number(m[2])&&d.getUTCDate()===Number(m[3]);})();
      if(!fechaValida || edad<16 || edad>100){this.errorActivacion='La edad del estudiante debe estar entre 16 y 100 años cumplidos.';return;}
    }
    this.activando=true;
    this.http.post<any>(`http://${this.ipServidor.trim()}/api_ionic/registro.php`,{accion:'tp_activarInvitacion',...f}).pipe(timeout(16000)).subscribe({
      next:r=>{recibirEtiquetasGrupos(r);this.activando=false;if(r?.status==='success'){
        this.mensajeActivacion=r.mensaje||'Acceso activado. Ya puedes iniciar sesión.';
        this.usuario.correo=f.identificador;
        this.formularioActivacion={identificador:'',codigo:'',nombre:'',segundo_nombre:'',apellido_paterno:'',apellido_materno:'',fecha_nacimiento:'',telefono:'',correo_personal:'',calle:'',numero_exterior:'',numero_interior:'',colonia:'',codigo_postal:'',ciudad:'',municipio:'',estado:'',pais:'México',contrasena:'',confirmacion:''};
      }else this.errorActivacion=r?.mensaje||'No fue posible activar el acceso.';this.cdr.detectChanges();},
      error:e=>{this.activando=false;this.errorActivacion=e?.error?.mensaje||'No fue posible activar el acceso. Revisa el servidor.';this.cdr.detectChanges();}
    });
  }
  recuperacionAbierta=false;
  identificadorRecuperacion='';mensajeRecuperacion='';errorRecuperacion='';enviandoRecuperacion=false;
  solicitarRecuperacion():void {
    if(this.enviandoRecuperacion||!this.identificadorRecuperacion.trim())return;
    this.enviandoRecuperacion=true;this.errorRecuperacion='';this.mensajeRecuperacion='';
    this.http.post<any>(`http://${this.ipServidor.trim()}/api_ionic/registro.php`,{accion:'tp_solicitarClave',identificador:this.identificadorRecuperacion.trim()}).pipe(timeout(12000)).subscribe({
      next:r=>{recibirEtiquetasGrupos(r);this.enviandoRecuperacion=false;if(r?.status==='success')this.mensajeRecuperacion=r.mensaje;else this.errorRecuperacion=r?.mensaje||'No se pudo solicitar.';this.cdr.detectChanges();},
      error:e=>{this.enviandoRecuperacion=false;this.errorRecuperacion=e?.error?.mensaje||'No se pudo comunicar con Administración.';this.cdr.detectChanges();}
    });
  }


  // En la web móvil utilizamos el host con el que se abrió Ionic por Wi-Fi.
  // En Android nativo, 10.0.2.2 corresponde al emulador; en celular físico
  // habrá que escribir la IP de la computadora en el formulario de acceso.
ipServidor: string =
  Capacitor.getPlatform() === 'ios'
    ? '192.168.1.69'
    : Capacitor.getPlatform() === 'android'
      ? '10.0.2.2'
      : (typeof window !== 'undefined' &&
          !['localhost', '127.0.0.1'].includes(window.location.hostname)
          ? window.location.hostname
          : 'localhost');

  gruposDocente: GrupoDocente[] = [];
  totalGruposDocente = 0;
  cargandoGruposDocente = false;
  errorGruposDocente = '';
  private versionConsultaGrupos = 0;

  horariosDocente: HorarioDocente[] = [];
  totalHorariosDocente = 0;
  cargandoHorariosDocente = false;
  errorHorariosDocente = '';
  private versionConsultaHorarios = 0;

  alumnosRelacionados: AlumnoRelacionado[] = [];
  totalAlumnosRelacionados = 0;
  cargandoAlumnosRelacionados = false;
  errorAlumnosRelacionados = '';
  private versionConsultaAlumnos = 0;

  fechaAsistencia:string=new Date().toLocaleDateString('sv-SE'); ofertaAsistencia=''; listaAsistencia:any[]=[]; cargandoAsistencia=false;
  guardandoAsistencia=false; mensajeAsistencia=''; errorAsistencia=''; private versionAsistencia=0;
  get opcionesAsistencia():GrupoDocente[]{return this.gruposDocente.filter(g=>Number(g.id_materia)>0);}
  get pendientesAsistencia():number{return this.listaAsistencia.filter(a=>a.estado==='SIN_REGISTRO').length;}
  cargarListaAsistencia():void{
    const version=++this.versionAsistencia,token=this.obtenerToken();
    const [id_grupo,id]=this.ofertaAsistencia.split('|');const id_materia=Number(id);this.listaAsistencia=[];this.cargandoAsistencia=false;this.errorAsistencia='';
    if(!token||!id_grupo||!id_materia||!this.fechaAsistencia)return;
    this.cargandoAsistencia=true;
    this.http.post<any>(this.urlRegistro(),{accion:'tp_listaAsistenciaDocente',id_grupo,id_materia,fecha:this.fechaAsistencia},{headers:this.encabezados(token)}).pipe(timeout(15000)).subscribe({
      next:r=>{recibirEtiquetasGrupos(r);if(version!==this.versionAsistencia||this.obtenerToken()!==token)return;this.cargandoAsistencia=false;if(r?.status==='success')this.listaAsistencia=r.alumnos||[];else this.errorAsistencia=r?.mensaje||'No se pudo consultar la lista.';this.cdr.detectChanges();},
      error:e=>{if(version!==this.versionAsistencia||this.obtenerToken()!==token)return;this.cargandoAsistencia=false;this.errorAsistencia=e?.error?.mensaje||'No se pudo consultar la lista. Intenta actualizar.';this.cdr.detectChanges();}
    });
  }
  registrarAsistencia(n_control:string,estado:string):void{this.guardarAsistencia('tp_guardarAsistenciaDocente',{n_control,estado});}
  registrarPresentesPendientes():void{
    const controles=this.listaAsistencia.filter(a=>a.estado==='SIN_REGISTRO').map(a=>String(a.n_control));
    if(!controles.length||!window.confirm(`¿Confirmas que los ${controles.length} alumnos sin registro estuvieron presentes? Las ausencias y justificaciones ya guardadas se conservarán.`))return;
    this.guardarAsistencia('tp_presentesPendientes',{controles});
  }
  private guardarAsistencia(accion:string,datos:Record<string,unknown>):void{
    const token=this.obtenerToken(),[id_grupo,id]=this.ofertaAsistencia.split('|'),id_materia=Number(id);
    if(!token||!id_grupo||!id_materia||this.guardandoAsistencia||this.cargandoAsistencia)return;
    this.guardandoAsistencia=true;this.errorAsistencia='';this.mensajeAsistencia='';
    this.http.post<any>(this.urlRegistro(),{accion,id_grupo,id_materia,fecha:this.fechaAsistencia,...datos},{headers:this.encabezados(token)}).pipe(timeout(20000)).subscribe({
      next:r=>{recibirEtiquetasGrupos(r);if(this.obtenerToken()!==token)return;this.guardandoAsistencia=false;if(r?.status==='success'){this.mensajeAsistencia=r.mensaje||'Asistencia guardada.';this.cargarListaAsistencia();}else this.errorAsistencia=r?.mensaje||'No se pudo guardar.';this.cdr.detectChanges();},
      error:e=>{if(this.obtenerToken()!==token)return;this.guardandoAsistencia=false;this.errorAsistencia=e?.error?.mensaje||'No se confirmó el guardado. Actualiza la lista antes de repetirlo.';this.cdr.detectChanges();}
    });
  }
  horariosInscritosAlumno:HorarioReferencia[]=[];
  get materiasInscritasResumen():HorarioReferencia[]{return [...new Map(this.horariosInscritosAlumno.map(h=>[h.id_grupo+'|'+h.nombre_materia,h])).values()];}
  horarioAlumnoConfirmado=false;
  opcionesHorarioOmitidas=0;
  totalOfertasHorario=0;
  get materiasHistoricasPendientes():number{
    if(!this.perfilAlumno)return 0;
    return this.vistaKardex.semestres.filter(s=>s.numero<this.perfilAlumno!.semestre_actual)
      .reduce((n,s)=>n+s.materias.filter(m=>m.estado==='sin_historial').length,0);
  }
  ofertaAlumno:OpcionCarga[]=[];cargasAlumno:SolicitudCarga[]=[];errorOferta='';mensajeOferta='';
  nombreMateriaAlumno(id:number):string {return this.planAlumno.find(m=>Number(m.id_materia)===Number(id))?.nombre_materia||'Materia '+id;}
  cargarOfertaAlumno():void {
    if(!this.sesionIniciada||this.rolActual!=='alumno')return;
    const token=this.obtenerToken();if(!token)return;
    this.http.post<any>(this.urlRegistro(),{accion:'tp_ofertaAlumno'},{headers:this.encabezados(token)}).pipe(timeout(12000)).subscribe({
      next:r=>{recibirEtiquetasGrupos(r);if(r?.status==='success')this.ofertaAlumno=r.grupos||[];else this.errorOferta=r?.mensaje||'No se pudo consultar la oferta.';this.cdr.detectChanges();},
      error:e=>{this.errorOferta=e?.error?.mensaje||'No se pudo consultar la oferta.';this.cdr.detectChanges();}
    });
    this.http.post<any>(this.urlRegistro(),{accion:'tp_misCargas'},{headers:this.encabezados(token)}).pipe(timeout(12000)).subscribe({
      next:r=>{recibirEtiquetasGrupos(r);if(r?.status==='success')this.cargasAlumno=r.solicitudes||[];this.cdr.detectChanges();},
      error:()=>{}
    });
  }
  solicitarCarga(grupo:string,materia:number):void {
    const token=this.obtenerToken();if(!token||!this.sesionIniciada||this.rolActual!=='alumno')return;
    this.http.post<any>(this.urlRegistro(),{accion:'tp_solicitarCarga',id_grupo:grupo,id_materia:materia},{headers:this.encabezados(token)}).pipe(timeout(12000)).subscribe({
      next:r=>{recibirEtiquetasGrupos(r);if(r?.status==='success'){this.mensajeOferta=r.mensaje;this.errorOferta='';this.cargarOfertaAlumno();}else this.errorOferta=r?.mensaje||'No se pudo enviar la solicitud.';this.cdr.detectChanges();},
      error:e=>{this.errorOferta=e?.error?.mensaje||'No fue posible enviar la solicitud.';this.cdr.detectChanges();}
    });
  }
  perfilAlumno: PerfilEstudiante | null = null;
  calificacionesAlumno: NotaEstudiante[] = [];
  planAlumno: MateriaPlan[] = [];
  vistaKardex: VistaDeKardex = construirVistaKardex([], [], 1);
  horariosAlumnoReferencia: HorarioReferencia[] = [];
  agendaSemanalAlumno: DiaDeAgenda[] = construirAgendaSemanal([]);
  calendarioSemanalAlumno: CalendarioSemanalVisual = construirCalendarioSemanal([]);
  horariosAlumnoKardex: HorarioReferencia[] = [];
  materiasCalificadasAlumno: DetalleMateriaCalificada[] = [];
  materiasReferenciaSinNota: MateriaReferenciaSinNota[] = [];
  ultimaActualizacionAlumno = '';
  cargandoExpedienteAlumno = false;
  errorExpedienteAlumno = '';
  private versionConsultaExpediente = 0;

  seccionDocente: 'inicio' | 'grupos' | 'horarios' | 'alumnos' | 'calificaciones' = 'grupos';
  seccionAlumno: 'inicio' | 'horario' | 'calificaciones' | 'kardex' = 'inicio';

  /** Navega hasta una sección del portal, dentro del desplazamiento real de Ionic. */
  async irASeccionDocente(seccion: 'grupos' | 'horarios' | 'alumnos' | 'calificaciones'): Promise<void> {
    if (!this.sesionIniciada || this.rolActual !== 'docente' || !this.contenido) return;

    if (this.guardandoEdicionNota || this.guardandoCalificacion) return;
    if (this.seccionDocente !== seccion) this.cancelarEdicionNota();
    this.seccionDocente = seccion;
    this.cdr.detectChanges();
    await this.contenido.scrollToTop(200);
  }

  get diaDocenteHoy():string {
    const d=new Intl.DateTimeFormat('es-MX',{weekday:'long',timeZone:'America/Mexico_City'}).format(new Date());return d.charAt(0).toUpperCase()+d.slice(1);
  }
  get clasesDocenteHoy():HorarioDocente[]{return this.horariosDocente.filter(h=>h.dia_semana===this.diaDocenteHoy).sort((a,b)=>a.hora_inicio.localeCompare(b.hora_inicio));}
  get proximaClaseDocente():HorarioDocente|undefined{
    const dias=['Domingo','Lunes','Martes','Miércoles','Jueves','Viernes','Sábado'];
    const hoy=dias.indexOf(this.diaDocenteHoy);const hora=new Intl.DateTimeFormat('en-GB',{hour:'2-digit',minute:'2-digit',hourCycle:'h23',timeZone:'America/Mexico_City'}).format(new Date());
    const distancia=(h:HorarioDocente)=>{let d=(dias.indexOf(h.dia_semana)-hoy+7)%7;if(d===0&&h.hora_inicio.slice(0,5)<hora)d=7;return d;};
    return [...this.horariosDocente].filter(h=>dias.includes(h.dia_semana)).sort((a,b)=>distancia(a)-distancia(b)||a.hora_inicio.localeCompare(b.hora_inicio))[0];
  }
  get pendientesTotalesDocente():number{return this.alumnosRelacionados.filter(a=>a.puede_calificar===true).length;}
  abrirPendientesDocente():void{
    if(this.guardandoCalificacion)return;
    const a=this.alumnosRelacionados.find(x=>x.puede_calificar===true);if(a)this.calificarAlumnoDirecto(a);else void this.irASeccionDocente('calificaciones');
  }
  pasarListaHoy(h:HorarioDocente):void{
    if(this.guardandoAsistencia)return;
    this.fechaAsistencia=new Intl.DateTimeFormat('sv-SE',{timeZone:'America/Mexico_City'}).format(new Date());
    this.abrirGrupoDocente(h.id_grupo,h.id_materia,false);
    setTimeout(()=>document.getElementById('pase-lista-docente')?.scrollIntoView({behavior:'smooth',block:'start'}),250);
  }
  filtroMateriaAlumnos = '';
  abrirGrupoDocente(grupo:string,materia:number,calificar:boolean):void {
    const key=grupo+'|'+materia;
    if(calificar&&this.guardandoCalificacion)return;
    if(!calificar&&this.guardandoAsistencia)return;
    if(calificar){this.cambiarPeriodoHistorial(this.periodoDocenteServidor);this.seleccionarGrupoMateria(key);void this.irASeccionDocente('calificaciones');}
    else {this.filtroMateriaAlumnos=key;this.ofertaAsistencia=key;this.cargarListaAsistencia();void this.irASeccionDocente('alumnos');}
  }
  notaVigenteAlumno(alumno: AlumnoRelacionado): CalificacionDocente | undefined {
    if (!this.periodoDocenteServidor) return undefined;
    return this.calificacionesDocente.find(c => c.id_kardex !== null && c.puede_editar &&
      c.periodo === this.periodoDocenteServidor && c.id_grupo === alumno.id_grupo &&
      c.n_control === alumno.n_control);
  }
  editarNotaAlumno(nota: CalificacionDocente): void {
    if (this.guardandoEdicionNota || this.guardandoCalificacion) return;
    this.cambiarPeriodoHistorial(this.periodoDocenteServidor);
    this.iniciarEdicionNota(nota);
  }
  calificarAlumnoDirecto(alumno:AlumnoRelacionado):void {
    if(alumno.puede_calificar !== true || this.guardandoCalificacion) return;
    this.seleccionarGrupoMateria(alumno.id_grupo+'|'+alumno.id_materia);
    this.cambiarPeriodoHistorial(this.periodoDocenteServidor);
    this.calificacionForm.n_control=alumno.n_control;
    void this.irASeccionDocente('calificaciones');
  }

  cambiarSeccionAlumno(seccion: 'inicio' | 'horario' | 'calificaciones' | 'kardex'): void {
    const anterior = this.seccionAlumno;
    this.seccionAlumno = seccion;
    // Al abrir el Kárdex, Calificaciones u Horario se pide información reciente.
    // Es útil cuando un docente acaba de registrar una nota en otra sesión.
    if (seccion !== 'inicio' && seccion !== anterior &&
        this.sesionIniciada && this.rolActual === 'alumno' &&
        this.perfilAlumno && !this.cargandoExpedienteAlumno) {
      this.cargarMiExpedienteAlumno(true);
    }
    this.cdr.detectChanges();
  }

  /** Exporta las alternativas visibles; jamás se anuncia como inscripción oficial. */
  async exportarHorarioReferencia(): Promise<void> {
    if (!this.sesionIniciada || this.rolActual !== 'alumno' || !this.perfilAlumno ||
        this.horariosAlumnoReferencia.length === 0) return;
    const campo = (valor: unknown): string => {
      let cadena = String(valor ?? '').replace(/\r|\n/g, ' ').trim();
      // Impide que las celdas textuales se interpreten como fórmulas en Excel.
      if (/^[=+@-]/.test(cadena)) cadena = "'" + cadena;
      return '"' + cadena.replace(/"/g, '""') + '"';
    };
    const filas: unknown[][] = [
      [this.horarioAlumnoConfirmado?'SESIONES DE CARGA AUTORIZADA. CONSULTAR VIGENCIA.':'PROPUESTA DE HORARIO NO OFICIAL. NO ACREDITA INSCRIPCIÓN.'],
      ['Día', 'Inicio', 'Fin', 'Materia', 'Grupo', 'Salón', 'Piso', 'Edificio', 'Docente'],
      ...this.agendaSemanalAlumno.flatMap(dia => dia.sesiones.map(s => [
        dia.nombre, s.hora_inicio, s.hora_fin, s.nombre_materia,
        s.id_grupo, s.tipo_salon, s.piso ?? '', s.nombre_edificio,
        s.nombre_docente ?? ''
      ]))
    ];
    const csv = '\uFEFF' + filas.map(f => f.map(campo).join(',')).join('\r\n');
    const nombre = this.horarioAlumnoConfirmado?'tecplus_horario_autorizado.csv':'tecplus_horario_propuesto.csv';
    const archivo = new File([csv], nombre, { type: 'text/csv;charset=utf-8' });
    // iOS no siempre admite la descarga directa de Blob dentro del WebView.
    // Usar primero la hoja de compartir cuando admita archivos.
    if (Capacitor.getPlatform() === 'ios' &&
        typeof navigator.share === 'function' &&
        typeof navigator.canShare === 'function' &&
        navigator.canShare({files:[archivo]})) {
      try {
        await navigator.share({files:[archivo],title:'Horario de TecPlus'});
        return;
      } catch (e: unknown) {
        if (e instanceof DOMException && e.name === 'AbortError') return;
      }
    }
    const enlace = document.createElement('a');
    const url = URL.createObjectURL(archivo);
    enlace.href = url;
    enlace.download = nombre;
    document.body.appendChild(enlace);
    enlace.click();
    enlace.remove();
    setTimeout(() => URL.revokeObjectURL(url), 2500);
  }

  get sesionesReferenciaAlumno(): number {
    return this.agendaSemanalAlumno.reduce((total, dia) => total + dia.sesiones.length, 0);
  }

  get diasConSesionesAlumno(): number {
    return this.agendaSemanalAlumno.filter(dia => dia.sesiones.length > 0).length;
  }

  /** Periodo lectivo del prototipo (validado también por PHP). */
  periodoAcademicoActual(): string {
    const hoy = new Date();
    const mes = hoy.getMonth();
    const anio = hoy.getFullYear();
    if (mes <= 5) return `ENE-JUN ${anio}`;
    if (mes >= 7) return `AGO-DIC ${anio}`;
    return ''; // Julio no corresponde a uno de los periodos configurados.
  }

  get pendientesGrupoDocente(): number { return this.alumnosCalificables.length; }

  estadoNotaFinal = estadoNotaFinal;

  get calificacionLista(): boolean {
    const f = this.calificacionForm;
    const nota = Number(f.calificacion);
    const periodo = this.periodoDocenteServidor;
    return this.historialVigente && this.sesionIniciada && this.rolActual === 'docente' &&
      !this.guardandoCalificacion && !this.guardandoEdicionNota && !this.cargandoGruposDocente && !this.cargandoAlumnosRelacionados &&
      typeof f.id_grupo === 'string' && f.id_grupo.length > 0 && this.gruposDocente.some(g => g.id_grupo === f.id_grupo && g.id_materia === f.id_materia) &&
      this.alumnosCalificables.some(a => a.n_control === f.n_control) &&
      /^[\p{L}0-9][\p{L}0-9 ./-]{2,39}$/u.test(periodo) &&
      ['ORDINARIO', 'REPITE', 'ESPECIAL'].includes(this.tipoCursoAutomatico) &&
      f.calificacion !== null && f.calificacion !== undefined && String(f.calificacion).trim() !== '' && Number.isFinite(nota) &&
      Number.isInteger(nota) && nota >= 0 && nota <= 100;
  }

  periodoDocenteServidor = '';
  periodoHistorial = '';
  historialInicializado = false;
  editandoNota: number | null = null;
  notaEditada: number | null = null;
  guardandoEdicionNota = false;

  get periodosHistorial(): string[] {
    const periodos = new Set(this.calificacionesDocente.map(c => c.periodo));
    if (this.periodoDocenteServidor) periodos.add(this.periodoDocenteServidor);
    const orden = (p: string) => Number(p.slice(-4))*10 + (p.startsWith('AGO-DIC')?3:p.startsWith('VERANO')?2:1);
    return [...periodos].filter(Boolean).sort((a,b)=>orden(b)-orden(a));
  }
  get historialVigente(): boolean {
    return !!this.periodoDocenteServidor && this.periodoHistorial === this.periodoDocenteServidor;
  }
  cambiarPeriodoHistorial(periodo: string): void {
    if(this.guardandoEdicionNota || this.guardandoCalificacion) return;
    this.periodoHistorial=periodo;this.filtroGrupoHistorial=null;this.filtroControlHistorial='';
    this.cancelarEdicionNota();this.mensajeCalificacion='';this.errorCalificacion='';
  }
  get gruposHistorial(): {id_grupo:string;nombre_materia:string}[] {
    const grupos=new Map<string,string>();
    for(const c of this.calificacionesDocente) if(c.periodo===this.periodoHistorial) grupos.set(c.id_grupo,c.nombre_materia);
    return [...grupos].map(([id_grupo,nombre_materia])=>({id_grupo,nombre_materia})).sort((a,b)=>a.nombre_materia.localeCompare(b.nombre_materia)||a.id_grupo.localeCompare(b.id_grupo));
  }
  iniciarEdicionNota(c: CalificacionDocente): void {
    if(!c.id_kardex || !c.puede_editar || !this.historialVigente || this.guardandoEdicionNota || this.guardandoCalificacion)return;
    this.editandoNota=c.id_kardex;this.notaEditada=c.calificacion;this.errorCalificacion='';this.mensajeCalificacion='';
  }
  cancelarEdicionNota(): void {if(!this.guardandoEdicionNota){this.editandoNota=null;this.notaEditada=null;}}
  get edicionNotaValida(): boolean {
    return this.editandoNota!==null && this.historialVigente && this.notaEditada!==null && String(this.notaEditada).trim()!=='' && Number.isInteger(Number(this.notaEditada)) && Number(this.notaEditada)>=0 && Number(this.notaEditada)<=100;
  }
  guardarEdicionNota(): void {
    if(!this.edicionNotaValida || this.guardandoEdicionNota || this.guardandoCalificacion || this.rolActual!=='docente' || !this.sesionIniciada)return;
    const token=this.obtenerToken();if(!token)return;
    const id=this.editandoNota,nota=Number(this.notaEditada);
    if(!this.calificacionesDocente.some(c=>c.id_kardex===id&&c.puede_editar&&c.periodo===this.periodoDocenteServidor))return;
    if(!window.confirm('¿Guardar la calificación '+nota+' ('+this.estadoNotaFinal(nota)+')?'))return;
    this.guardandoEdicionNota=true;this.errorCalificacion='';this.mensajeCalificacion='';
    this.http.post<{status:string;mensaje?:string}>(this.urlRegistro(),{accion:'editarCalificacionDocente',id_kardex:id,calificacion:nota},{headers:this.encabezados(token)}).pipe(timeout(20000)).subscribe({
      next:r=>{recibirEtiquetasGrupos(r);if(!this.sesionIniciada||this.rolActual!=='docente'||this.obtenerToken()!==token)return;
        this.guardandoEdicionNota=false;
        if(r.status==='success'){this.cancelarEdicionNota();this.mensajeCalificacion=r.mensaje||'Calificación actualizada.';this.cargarMisCalificacionesDocente();this.cargarMisAlumnosRelacionados();}
        else this.errorCalificacion=r.mensaje||'No se pudo actualizar la calificación.';
        this.cdr.detectChanges();},
      error:e=>{if(!this.sesionIniciada||this.rolActual!=='docente'||this.obtenerToken()!==token)return;
        this.guardandoEdicionNota=false;this.errorCalificacion=e?.error?.mensaje||'No se confirmó la actualización. Consulta el historial antes de intentarlo nuevamente.';this.cdr.detectChanges();}
    });
  }
  calificacionesDocente: CalificacionDocente[] = [];
  cargandoCalificaciones = false;
  guardandoCalificacion = false;
  mensajeCalificacion = '';
  errorCalificacion = '';
  private versionCalificaciones = 0;

  calificacionForm: {
    id_grupo: string | null;
    id_materia: number;
    n_control: string;
    periodo: string;
    tipo_calificacion: string;
    calificacion: number | null;
  } = {
    id_grupo: null,
    id_materia: 0,
    n_control: '',
    periodo: '',
    tipo_calificacion: 'ORDINARIO',
    calificacion: null
  };

  filtroGrupoAlumnos: string | null = null;

  get alumnosRelacionadosFiltrados(): AlumnoRelacionado[] {
    return this.alumnosRelacionados.filter(a => !this.filtroMateriaAlumnos || (a.id_grupo+'|'+a.id_materia)===this.filtroMateriaAlumnos);
  }

  filtroGrupoHistorial: string | null = null;
  filtroControlHistorial = '';

  get calificacionesDocenteFiltradas(): CalificacionDocente[] {
    return this.calificacionesDocente.filter(c =>
      c.periodo === this.periodoHistorial &&
      (this.filtroGrupoHistorial === null || c.id_grupo === this.filtroGrupoHistorial) &&
      (!this.filtroControlHistorial || c.n_control === this.filtroControlHistorial)
    );
  }

  get alumnosHistorial(): {n_control:string; nombre_alumno:string}[] {
    const vistos = new Map<string,string>();
    for (const c of this.calificacionesDocente) {
      if (c.periodo === this.periodoHistorial && (this.filtroGrupoHistorial === null || c.id_grupo === this.filtroGrupoHistorial)) {
        vistos.set(c.n_control,c.nombre_alumno);
      }
    }
    return [...vistos].map(([n_control,nombre_alumno])=>({n_control,nombre_alumno}));
  }

  get tipoCursoAutomatico(): string {
    return this.alumnosCalificables.find(a => a.n_control === this.calificacionForm.n_control)?.tipo_curso || '';
  }

  get alumnosCalificables(): AlumnoRelacionado[] {
    return this.alumnosRelacionados.filter(a => a.puede_calificar === true && a.id_grupo === this.calificacionForm.id_grupo && a.id_materia === this.calificacionForm.id_materia);
  }

  seleccionarGrupoMateria(key:string):void {
    if(this.guardandoCalificacion)return;
    const [grupo,materia]=(key||'').split('|');
    this.calificacionForm.id_grupo=grupo||null;
    this.calificacionForm.id_materia=Number(materia||0);
    this.alCambiarGrupo();
  }

  alCambiarGrupo(): void {
    this.calificacionForm.n_control = this.alumnosCalificables[0]?.n_control || '';
    this.calificacionForm.calificacion = null;

    this.mensajeCalificacion = '';
    this.errorCalificacion = '';
  }

  constructor(
    private http: HttpClient,
    private toastCtrl: ToastController,
    private cdr: ChangeDetectorRef
  ) {}

  private normalizarRol(valor: unknown): RolUsuario {
    if (typeof valor !== 'string') return null;
    switch (valor.trim().toUpperCase()) {
      case 'ADMINISTRATIVO':
      case 'ADMINISTRADOR': return 'administrador';
      case 'DOCENTE': return 'docente';
      case 'ALUMNO': return 'alumno';
      default: return null;
    }
  }

  ngOnInit(): void {
    const servidor = sessionStorage.getItem('ambar_servidor');
    if (servidor) this.ipServidor = servidor;
    try {
      const sesion = JSON.parse(sessionStorage.getItem('ambar_sesion') || 'null');
      const rol = this.normalizarRol(sesion?.rol);
      const token = sesion?.token;
      if (!rol || typeof token !== 'string' || token.length < 26) {
        sessionStorage.removeItem('ambar_sesion');
        return;
      }
      // Evita mostrar un panel privado hasta verificar la sesión con PHP.
      this.validandoSesion = true;
      const url = `http://${this.ipServidor.trim()}/api_ionic/login.php`;
      this.http.post<{success:boolean; usuario?:{rol?:string}}>(
        url, {accion:'verificarSesion'},
        {headers:new HttpHeaders({Authorization:`Bearer ${token}`})}
      ).pipe(timeout(12000)).subscribe({
        next: r => {recibirEtiquetasGrupos(r);
          this.validandoSesion = false;
          if (r.success && this.normalizarRol(r.usuario?.rol) === rol) {
            this.sesionIniciada = true;
            this.rolActual = rol;
            this.nombreActual = String(sesion.nombre || '').trim();
            if (rol === 'docente') this.cargarMisGruposDocente();
            if (rol === 'alumno') this.cargarMiExpedienteAlumno();
          } else {
            sessionStorage.removeItem('ambar_sesion');
            this.errorInicioSesion = 'Tu sesión venció. Inicia sesión nuevamente.';
          }
          this.cdr.detectChanges();
        },
        error: e => {
          this.validandoSesion = false;
          // No mostramos datos de una sesión que no logramos comprobar.
          if (e.status === 401 || e.status === 403) {
            sessionStorage.removeItem('ambar_sesion');
            this.errorInicioSesion = 'Tu sesión ya no está activa. Inicia sesión nuevamente.';
          } else {
            this.errorInicioSesion = 'No se pudo verificar la sesión; comprueba Apache y la dirección del servidor.';
          }
          this.cdr.detectChanges();
        }
      });
    } catch {
      sessionStorage.removeItem('ambar_sesion');
    }
  }

  private obtenerToken(): string {
    try {
      const sesion = JSON.parse(sessionStorage.getItem('ambar_sesion') || '{}');
      return typeof sesion.token === 'string' ? sesion.token : '';
    } catch {
      return '';
    }
  }

  private urlRegistro(): string {
    const servidor = sessionStorage.getItem('ambar_servidor') || this.ipServidor;
    return `http://${servidor.trim()}/api_ionic/registro.php`;
  }

  private encabezados(token: string): HttpHeaders {
    return new HttpHeaders({ Authorization: `Bearer ${token}` });
  }

  private sesionDocenteVigente(token: string, version: number, actual: number): boolean {
    return version === actual && this.sesionIniciada &&
      this.rolActual === 'docente' && this.obtenerToken() === token;
  }

  login(): void {
    if (this.cargando) return;
    // Permite escribir localhost, IP, IP:puerto y también http://IP.
    const servidor = this.ipServidor.trim().replace(/^https?:\/\//i, '').replace(/\/+$/, '');
    if (!/^[a-zA-Z0-9.-]+(?::[0-9]{2,5})?$/.test(servidor)) {
      void this.mostrarToast('Escribe localhost o la IP de la computadora, sin rutas adicionales.');
      return;
    }
    this.ipServidor = servidor;
    if (typeof this.usuario.correo !== 'string' || !this.usuario.correo.trim() ||
        typeof this.usuario.contra !== 'string' || !this.usuario.contra.trim()) {
      void this.mostrarToast('Por favor, llena todos los campos');
      return;
    }
    this.cargando = true;
    this.errorInicioSesion = '';
    this.cdr.detectChanges();
    const url = `http://${this.ipServidor.trim()}/api_ionic/login.php`;
    this.http.post<any>(url, { ...this.usuario, correo: this.usuario.correo.trim() }).pipe(timeout(15000)).subscribe({
      next: (respuesta) => {recibirEtiquetasGrupos(respuesta);
        this.cargando = false;
        const rol = this.normalizarRol(respuesta?.usuario?.rol);
        const token = respuesta?.token;
        if (respuesta?.success === true && rol &&
            typeof token === 'string' && token.length >= 26) {
          const nombre = String(respuesta.usuario?.nombre ||
            respuesta.usuario?.correo || this.usuario.correo).trim();
          try {
            sessionStorage.setItem('ambar_sesion', JSON.stringify({
              id: respuesta.usuario?.id_usuario ?? respuesta.usuario?.id,
              token, rol, nombre
            }));
            sessionStorage.setItem('ambar_servidor', this.ipServidor.trim());
          } catch {
            void this.mostrarToast('No se pudo guardar la sesión');
            this.cdr.detectChanges();
            return;
          }
          this.sesionIniciada = true;
          this.rolActual = rol;
          this.nombreActual = nombre;
          this.usuario.contra = '';
          this.limpiarDatosDocente();
          this.limpiarDatosAlumno();
          this.cdr.detectChanges();
          void this.mostrarToast('¡Bienvenido!');
          if (rol === 'docente') this.cargarMisGruposDocente();
          if (rol === 'alumno') this.cargarMiExpedienteAlumno();
        } else {
          sessionStorage.removeItem('ambar_sesion');
          this.sesionIniciada = false;
          this.rolActual = null;
          this.nombreActual = '';
          this.limpiarDatosDocente();
          this.limpiarDatosAlumno();
          this.cdr.detectChanges();
          void this.mostrarToast(respuesta?.message || 'Credenciales incorrectas');
        }
      },
      error: (error) => {
        this.cargando = false;
        console.error('Error de inicio de sesión:', error.status);
        sessionStorage.removeItem('ambar_sesion');
        this.sesionIniciada = false;
        this.rolActual = null;
        this.nombreActual = '';
        this.limpiarDatosDocente();
        this.limpiarDatosAlumno();
        this.cdr.detectChanges();
        void this.mostrarToast('Error al conectar con el servidor');
      }
    });
  }

  // El servidor identifica al alumno desde su propia sesión y tabla de vínculo.
  cargarMiExpedienteAlumno(conservarVista = false): void {
    if (!this.sesionIniciada || this.rolActual !== 'alumno') return;
    const token = this.obtenerToken();
    if (!token) { this.errorExpedienteAlumno = 'Sesión estudiantil inválida'; return; }
    const version = ++this.versionConsultaExpediente;
    // Al actualizar, conservamos la pantalla anterior mientras llega la respuesta.
    // Al iniciar una sesión nueva, en cambio, nunca reutilizamos datos previos.
    if (!conservarVista) {
      this.perfilAlumno = null;
      this.calificacionesAlumno = [];
      this.planAlumno = [];
      this.vistaKardex = construirVistaKardex([], [], 1);
      this.horariosAlumnoReferencia = [];
      this.horarioAlumnoConfirmado=false;this.opcionesHorarioOmitidas=0;this.totalOfertasHorario=0;
      this.agendaSemanalAlumno = construirAgendaSemanal([]);
      this.calendarioSemanalAlumno = construirCalendarioSemanal([]);
      this.horariosAlumnoKardex = [];
      this.materiasCalificadasAlumno = [];
      this.materiasReferenciaSinNota = [];
      this.ultimaActualizacionAlumno = '';
    }
    this.errorExpedienteAlumno = '';
    this.cargandoExpedienteAlumno = true;
    this.cdr.detectChanges();
    this.http.post<RespuestaMiExpediente>(this.urlRegistro(), {accion:'miExpedienteAlumno'},
      {headers:this.encabezados(token)}).pipe(timeout(20000)).subscribe({
      next: r => {recibirEtiquetasGrupos(r);
        if (version !== this.versionConsultaExpediente || !this.sesionIniciada ||
            this.rolActual !== 'alumno' || token !== this.obtenerToken()) return;
        this.cargandoExpedienteAlumno = false;
        if (r.status === 'success' && r.perfil) {
          this.perfilAlumno = {...r.perfil, semestre_actual:Number(r.perfil.semestre_actual)};
          this.calificacionesAlumno = (Array.isArray(r.kardex) ? r.kardex : []).map(x=>({...x,id_materia:Number(x.id_materia),calificacion:Number(x.calificacion),creditos:Number(x.creditos)}));
          this.planAlumno = (Array.isArray(r.plan_estudios) ? r.plan_estudios : []).map(x=>({...x, id_materia:Number(x.id_materia),semestre:Number(x.semestre), creditos:Number(x.creditos)}));
          this.vistaKardex = construirVistaKardex(this.planAlumno, this.calificacionesAlumno, this.perfilAlumno.semestre_actual);
          const alternativas=Array.isArray(r.horarios_referencia)?r.horarios_referencia:[];
          this.horariosInscritosAlumno=Array.isArray(r.horarios_inscritos)?r.horarios_inscritos:[];
          const seleccion=elegirHorarioEstudiantil(this.planAlumno,this.perfilAlumno.semestre_actual,alternativas,this.horariosInscritosAlumno);
          this.horariosAlumnoReferencia=seleccion.horarios;
          this.horarioAlumnoConfirmado=seleccion.oficial;
          this.opcionesHorarioOmitidas=seleccion.omitidas;
          this.totalOfertasHorario=seleccion.totalOpciones;
          this.agendaSemanalAlumno=construirAgendaSemanal(seleccion.horarios);
          this.calendarioSemanalAlumno=construirCalendarioSemanal(seleccion.horarios);
          this.horariosAlumnoKardex=Array.isArray(r.horarios_kardex)?r.horarios_kardex:[];
          this.cargarOfertaAlumno();
          const vistasCalificaciones = construirDetalleCalificaciones(
            this.calificacionesAlumno, this.planAlumno, this.horariosAlumnoReferencia,
            this.horariosAlumnoKardex, this.perfilAlumno.semestre_actual
          );
          this.materiasCalificadasAlumno = vistasCalificaciones.calificados;
          this.materiasReferenciaSinNota = vistasCalificaciones.sinNota;
          this.ultimaActualizacionAlumno = new Date().toLocaleString('es-MX', {
            dateStyle: 'short', timeStyle: 'short'
          });
          this.nombreActual = [r.perfil.nombres,r.perfil.apellido_paterno,r.perfil.apellido_materno].filter(Boolean).join(' ');
        } else {
          this.errorExpedienteAlumno = (conservarVista && this.perfilAlumno
            ? 'No se pudo actualizar: se muestran los últimos datos consultados. '
            : '') + (r.mensaje || 'No fue posible cargar tu expediente');
        }
        this.cdr.detectChanges();
      },
      error:e=>{
        if (version !== this.versionConsultaExpediente || !this.sesionIniciada ||
            this.rolActual !== 'alumno' || this.obtenerToken() !== token) return;
        this.cargandoExpedienteAlumno = false;
        if (e.status === 401 || e.status === 403) {
          // No conservar en pantalla datos privados si el servidor revoca el acceso.
          this.perfilAlumno = null;
          this.calificacionesAlumno = [];
          this.planAlumno = [];
          this.vistaKardex = construirVistaKardex([], [], 1);
          this.horariosAlumnoReferencia = [];
          this.horarioAlumnoConfirmado=false;this.opcionesHorarioOmitidas=0;this.totalOfertasHorario=0;
          this.agendaSemanalAlumno = construirAgendaSemanal([]);
          this.calendarioSemanalAlumno = construirCalendarioSemanal([]);
          this.horariosAlumnoKardex = [];
          this.materiasCalificadasAlumno = [];
          this.materiasReferenciaSinNota = [];
          this.ultimaActualizacionAlumno = '';
          this.errorExpedienteAlumno = 'La sesión ya no tiene permiso para ver el expediente. Vuelve a iniciar sesión.';
        } else {
          this.errorExpedienteAlumno = (conservarVista && this.perfilAlumno
            ? 'No se pudo actualizar. Sigues viendo la última consulta. '
            : '') + (e.error?.mensaje || 'No se pudo consultar tu expediente. Verifica la conexión.');
        }
        this.cdr.detectChanges();
      }
    });
  }

  // Botón "Actualizar mis grupos": refresca las tres secciones.
  cargarMisGruposDocente(): void {
    if (!this.sesionIniciada || this.rolActual !== 'docente') return;
    this.cargarMisHorariosDocente();
    this.cargarMisAlumnosRelacionados();
    this.cargarMisCalificacionesDocente();

    const token = this.obtenerToken();
    if (!token) {
      this.errorGruposDocente = 'No existe una sesión docente válida';
      this.cdr.detectChanges();
      return;
    }
    const version = ++this.versionConsultaGrupos;
    this.gruposDocente = [];
    this.totalGruposDocente = 0;
    this.errorGruposDocente = '';
    this.cargandoGruposDocente = true;
    this.cdr.detectChanges();

    this.http.post<RespuestaGrupos>(
      this.urlRegistro(), { accion: 'misGruposDocente' },
      { headers: this.encabezados(token) }
    ).pipe(timeout(20000)).subscribe({
      next: (r) => {recibirEtiquetasGrupos(r);
        if (!this.sesionDocenteVigente(token, version, this.versionConsultaGrupos)) return;
        this.cargandoGruposDocente = false;
        if (r.status === 'success' && Array.isArray(r.grupos)) {
          this.gruposDocente = r.grupos.map(g => ({
            ...g, id_grupo: String(g.id_grupo),
            id_materia: Number(g.id_materia),
            capacidad: Number(g.capacidad),
            semestre: Number(g.semestre),
            creditos: Number(g.creditos)
          }));
          this.totalGruposDocente = this.gruposDocente.length;
        } else {
          this.errorGruposDocente = r.mensaje || 'No se pudieron consultar tus grupos';
        }
        this.cdr.detectChanges();
      },
      error: (e) => {
        if (!this.sesionDocenteVigente(token, version, this.versionConsultaGrupos)) return;
        this.cargandoGruposDocente = false;
        this.errorGruposDocente = e.error?.mensaje ||
          (e.status === 401 || e.status === 403
            ? 'Tu sesión no tiene permisos para consultar grupos'
            : 'Error al conectar con el servidor');
        this.cdr.detectChanges();
      }
    });
  }

  cargarMisHorariosDocente(): void {
    if (!this.sesionIniciada || this.rolActual !== 'docente') return;
    const token = this.obtenerToken();
    if (!token) {
      this.errorHorariosDocente = 'No existe una sesión docente válida';
      this.cdr.detectChanges();
      return;
    }
    const version = ++this.versionConsultaHorarios;
    this.horariosDocente = [];
    this.totalHorariosDocente = 0;
    this.errorHorariosDocente = '';
    this.cargandoHorariosDocente = true;
    this.cdr.detectChanges();

    this.http.post<RespuestaHorarios>(
      this.urlRegistro(), { accion: 'misHorariosDocente' },
      { headers: this.encabezados(token) }
    ).pipe(timeout(20000)).subscribe({
      next: (r) => {recibirEtiquetasGrupos(r);
        if (!this.sesionDocenteVigente(token, version, this.versionConsultaHorarios)) return;
        this.cargandoHorariosDocente = false;
        if (r.status === 'success' && Array.isArray(r.horarios)) {
          this.horariosDocente = r.horarios.map(h => ({
            ...h, id_horario: Number(h.id_horario), id_grupo: String(h.id_grupo),
            id_materia: Number(h.id_materia), id_salon: Number(h.id_salon),
            semestre: Number(h.semestre), piso: Number(h.piso)
          }));
          this.totalHorariosDocente = this.horariosDocente.length;
        } else {
          this.errorHorariosDocente = r.mensaje || 'No se pudieron consultar tus horarios';
        }
        this.cdr.detectChanges();
      },
      error: (e) => {
        if (!this.sesionDocenteVigente(token, version, this.versionConsultaHorarios)) return;
        this.cargandoHorariosDocente = false;
        this.errorHorariosDocente = e.error?.mensaje ||
          (e.status === 401 || e.status === 403
            ? 'Tu sesión no tiene permisos para consultar horarios'
            : 'Error al conectar con el servidor');
        this.cdr.detectChanges();
      }
    });
  }

  // Los resultados son coincidencias académicas, no inscripciones confirmadas.
  cargarMisAlumnosRelacionados(): void {
    if (!this.sesionIniciada || this.rolActual !== 'docente') return;
    const token = this.obtenerToken();
    if (!token) {
      this.errorAlumnosRelacionados = 'No existe una sesión docente válida';
      this.cdr.detectChanges();
      return;
    }
    const version = ++this.versionConsultaAlumnos;
    this.alumnosRelacionados = [];
    this.totalAlumnosRelacionados = 0;
    this.errorAlumnosRelacionados = '';
    this.cargandoAlumnosRelacionados = true;
    this.cdr.detectChanges();

    this.http.post<RespuestaAlumnos>(
      this.urlRegistro(), { accion: 'misAlumnosRelacionadosDocente' },
      { headers: this.encabezados(token) }
    ).pipe(timeout(20000)).subscribe({
      next: (r) => {recibirEtiquetasGrupos(r);
        if (!this.sesionDocenteVigente(token, version, this.versionConsultaAlumnos)) return;
        this.cargandoAlumnosRelacionados = false;
        if (r.status === 'success' && Array.isArray(r.alumnos)) {
          this.alumnosRelacionados = r.alumnos.map(a => ({
            ...a, id_grupo: String(a.id_grupo), id_materia: Number(a.id_materia),
            semestre_materia: Number(a.semestre_materia),
            semestre_actual: Number(a.semestre_actual)
          }));
          this.totalAlumnosRelacionados = this.alumnosRelacionados.length;
          if(this.calificacionForm.id_grupo && !this.alumnosCalificables.some(a=>a.n_control===this.calificacionForm.n_control)){this.calificacionForm.n_control=this.alumnosCalificables[0]?.n_control||'';this.calificacionForm.calificacion=null;}
        } else {
          this.errorAlumnosRelacionados = r.mensaje ||
            'No se pudieron consultar los alumnos relacionados';
        }
        this.cdr.detectChanges();
      },
      error: (e) => {
        if (!this.sesionDocenteVigente(token, version, this.versionConsultaAlumnos)) return;
        this.cargandoAlumnosRelacionados = false;
        this.errorAlumnosRelacionados = e.error?.mensaje ||
          (e.status === 401 || e.status === 403
            ? 'Tu sesión no tiene permisos para consultar alumnos'
            : 'Error al conectar con el servidor');
        this.cdr.detectChanges();
      }
    });
  }

  cargarMisCalificacionesDocente(): void {
    if (!this.sesionIniciada || this.rolActual !== 'docente') return;
    const token = this.obtenerToken();
    if (!token) { this.errorCalificacion = 'Inicia sesión como docente'; return; }
    const version = ++this.versionCalificaciones;
    this.cargandoCalificaciones = true;
    this.errorCalificacion = '';
    this.cdr.detectChanges();
    this.http.post<RespuestaCalificaciones>(this.urlRegistro(),
      { accion: 'misCalificacionesDocente' },
      { headers: this.encabezados(token) }
    ).pipe(timeout(20000)).subscribe({
      next: r => {recibirEtiquetasGrupos(r);
        if (!this.sesionDocenteVigente(token, version, this.versionCalificaciones)) return;
        this.cargandoCalificaciones = false;
        if (r.status === 'success' && Array.isArray(r.calificaciones)) {
          this.calificacionesDocente = r.calificaciones.map(c => ({
            ...c, id_kardex: c.id_kardex==null ? null : Number(c.id_kardex),
            id_grupo: String(c.id_grupo), calificacion: c.calificacion==null ? null : Number(c.calificacion)
          }));
          this.periodoDocenteServidor=r.periodo_actual||'';
          if(!this.historialInicializado || !this.periodosHistorial.includes(this.periodoHistorial)){
            this.periodoHistorial=this.periodoDocenteServidor||this.periodosHistorial[0]||'';
            this.filtroGrupoHistorial=null;this.filtroControlHistorial='';this.historialInicializado=true;
          }
        } else this.errorCalificacion = r.mensaje || 'No fue posible consultar las calificaciones';
        this.cdr.detectChanges();
      },
      error: e => {
        if (!this.sesionDocenteVigente(token, version, this.versionCalificaciones)) return;
        this.cargandoCalificaciones = false;
        this.errorCalificacion = e.error?.mensaje || 'No se pudo conectar con el servidor';
        this.cdr.detectChanges();
      }
    });
  }

  guardarCalificacionDocente(): void {
    if (this.guardandoCalificacion || !this.sesionIniciada || this.rolActual !== 'docente') return;
    const f = {...this.calificacionForm};
    if (!this.calificacionLista) {
      this.errorCalificacion = 'Revisa grupo, alumno y nota. Solo se permite capturar en el periodo lectivo activo.';
      return;
    }
    const grupo = this.gruposDocente.find(g => g.id_grupo === f.id_grupo && g.id_materia === f.id_materia);
    const alumno = this.alumnosCalificables.find(a => a.n_control === f.n_control);
    if (!grupo || !alumno) {
      this.errorCalificacion = 'Selecciona un alumno relacionado con un grupo que tengas asignado.';
      return;
    }
    const confirmado = window.confirm(
      `¿Registrar la calificación final ${f.calificacion} (${this.estadoNotaFinal(f.calificacion)}) de ${alumno.nombre_alumno} en ${grupo.nombre_materia} (${this.periodoDocenteServidor})?`
    );
    if (!confirmado) return;
    const token = this.obtenerToken();
    if (!token) { this.errorCalificacion = 'Tu sesión ya no está disponible'; return; }
    this.guardandoCalificacion = true;
    this.mensajeCalificacion = '';
    this.errorCalificacion = '';
    this.http.post<{status: string; mensaje?: string}>(
      this.urlRegistro(),
      { accion: 'registrarCalificacionDocente', ...f, tipo_calificacion: this.tipoCursoAutomatico, periodo: this.periodoDocenteServidor, calificacion: Number(f.calificacion) },
      { headers: this.encabezados(token) }
    ).pipe(timeout(20000)).subscribe({
      next: r => {recibirEtiquetasGrupos(r);
        if (!this.sesionIniciada || this.rolActual !== 'docente' || this.obtenerToken() !== token) return;
        this.guardandoCalificacion = false;
        if (r.status === 'success') {
          this.mensajeCalificacion = r.mensaje || 'Calificación guardada';
          const baja = alumno.tipo_curso === 'ESPECIAL' && Number(f.calificacion) < 70;
          this.calificacionForm.n_control = '';
          this.calificacionForm.calificacion = null;
          this.alumnosRelacionados = this.alumnosRelacionados.map(a => a.n_control === alumno.n_control && (a.id_materia === alumno.id_materia || baja) ? {...a, puede_calificar: false, motivo_captura: 'Calificación final registrada.'} : a);
          this.calificacionForm.n_control = this.alumnosCalificables[0]?.n_control || '';
          this.mensajeCalificacion += this.calificacionForm.n_control ? ' · Siguiente alumno seleccionado.' : ' · No quedan alumnos pendientes en este grupo.';
          this.cargarMisCalificacionesDocente();
          this.cargarMisAlumnosRelacionados();
        } else this.errorCalificacion = r.mensaje || 'No fue posible guardar la calificación';
        this.cdr.detectChanges();
      },
      error: e => {
        if (!this.sesionIniciada || this.rolActual !== 'docente' || this.obtenerToken() !== token) return;
        this.guardandoCalificacion = false;
        this.errorCalificacion = e?.name === 'TimeoutError' ? 'No se confirmó el guardado. Actualiza el historial antes de volver a intentarlo.' : (e.error?.mensaje || 'No se pudo registrar la calificación');
        this.cdr.detectChanges();
      }
    });
  }

  private limpiarDatosAlumno(): void {
    this.limpiarContacto();
    ++this.versionConsultaExpediente;
    this.perfilAlumno = null;
    this.calificacionesAlumno = [];
    this.planAlumno = [];
    this.vistaKardex = construirVistaKardex([], [], 1);
    this.horariosAlumnoReferencia = [];
    this.agendaSemanalAlumno = construirAgendaSemanal([]);
    this.calendarioSemanalAlumno = construirCalendarioSemanal([]);
    this.horariosAlumnoKardex = [];
    this.materiasCalificadasAlumno = [];
    this.materiasReferenciaSinNota = [];
    this.ultimaActualizacionAlumno = '';
    this.horariosInscritosAlumno=[];this.ofertaAlumno=[];this.cargasAlumno=[];
    this.cargandoExpedienteAlumno = false;
    this.errorExpedienteAlumno = '';
    this.seccionAlumno = 'inicio';
  }

  private limpiarDatosDocente(): void {
    ++this.versionAsistencia;this.listaAsistencia=[];this.ofertaAsistencia='';this.cargandoAsistencia=false;this.guardandoAsistencia=false;this.mensajeAsistencia='';this.errorAsistencia='';
    this.versionConsultaGrupos++;
    this.versionConsultaHorarios++;
    this.versionConsultaAlumnos++;
    this.versionCalificaciones++;
    this.calificacionesDocente = [];
    this.periodoDocenteServidor="";this.periodoHistorial="";this.historialInicializado=false;this.filtroGrupoHistorial=null;this.filtroControlHistorial="";this.editandoNota=null;this.notaEditada=null;this.guardandoEdicionNota=false;
    this.cargandoCalificaciones = false;
    this.guardandoCalificacion = false;
    this.mensajeCalificacion = '';
    this.errorCalificacion = '';
    this.calificacionForm = { id_grupo: null, id_materia:0, n_control: '', periodo: '', tipo_calificacion: 'ORDINARIO', calificacion: null };
    this.seccionDocente = 'grupos';this.filtroMateriaAlumnos='';

    this.gruposDocente = [];
    this.totalGruposDocente = 0;
    this.cargandoGruposDocente = false;
    this.errorGruposDocente = '';
    this.horariosDocente = [];
    this.totalHorariosDocente = 0;
    this.cargandoHorariosDocente = false;
    this.errorHorariosDocente = '';
    this.alumnosRelacionados = [];
    this.totalAlumnosRelacionados = 0;
    this.cargandoAlumnosRelacionados = false;
    this.errorAlumnosRelacionados = '';
  }

  claveAnterior='';claveNueva='';cambiandoClave=false;mensajeClave='';
  cambiarMiClave():void{
    if(this.cambiandoClave || this.claveNueva.length<10 || !this.claveAnterior)return;
    const token=this.obtenerToken();if(!token){this.mensajeClave='Inicia sesión nuevamente.';return;}
    const servidor=sessionStorage.getItem('ambar_servidor')||this.ipServidor;
    this.cambiandoClave=true;this.mensajeClave='';this.cdr.detectChanges();
    this.http.post<any>(`http://${servidor.trim()}/api_ionic/login.php`,{
      accion:'cambiarClave',anterior:this.claveAnterior,nueva:this.claveNueva
    },{headers:this.encabezados(token)}).pipe(timeout(12000)).subscribe({
      next:r=>{recibirEtiquetasGrupos(r);this.cambiandoClave=false;this.claveAnterior='';this.claveNueva='';
        if(r?.success===true){this.mensajeClave='Contraseña cambiada. Inicia sesión con la nueva.';this.cerrarSesion();}
        else this.mensajeClave=r?.message||'No fue posible cambiar la contraseña.';
        this.cdr.detectChanges();},
      error:e=>{this.cambiandoClave=false;this.claveAnterior='';this.claveNueva='';this.mensajeClave=e?.error?.message||'No se pudo cambiar la contraseña.';this.cdr.detectChanges();}
    });
  }
  cerrarSesion(): void {
    this.limpiarContacto();
    const token = this.obtenerToken();
    const servidor = sessionStorage.getItem('ambar_servidor') || this.ipServidor;
    if (token) {
      this.http.post(
        `http://${servidor.trim()}/api_ionic/login.php`,
        { accion: 'logout' },
        { headers: this.encabezados(token) }
      ).subscribe({ error: () => console.warn('No se confirmó el cierre de sesión en PHP') });
    }
    sessionStorage.removeItem('ambar_sesion');
    this.sesionIniciada = false;
    this.rolActual = null;
    this.nombreActual = '';
    this.usuario = { correo: '', contra: '' };
    this.cargando = false;
    this.limpiarDatosDocente();
    this.limpiarDatosAlumno();
    this.cdr.detectChanges();
    void this.mostrarToast('Sesión cerrada correctamente');
  }

  async mostrarToast(mensaje: string): Promise<void> {
    const toast = await this.toastCtrl.create({
      message: mensaje, duration: 2000, position: 'bottom'
    });
    await toast.present();
  }
}
