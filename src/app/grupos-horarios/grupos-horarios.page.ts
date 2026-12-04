import { recibirEtiquetasGrupos, nombreGrupoOriginal, nombresGruposOriginales } from '../shared/grupos-originales';
import { SiteFooterComponent } from '../shared/site-footer/site-footer.component';
import { Component, OnInit, ChangeDetectorRef, DestroyRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { HttpClient, HttpHeaders } from '@angular/common/http';
import { RouterLink } from '@angular/router';
import { Capacitor } from '@capacitor/core';
import { timeout, finalize } from 'rxjs';
import { IonHeader, IonToolbar, IonTitle, IonContent, IonButton, IonItem, IonInput, IonSelect, IonSelectOption } from '@ionic/angular';

type Dia = {dia_semana:string; horas:number; hora_inicio:string};
@Component({
  selector:'app-grupos-horarios', standalone:true,
  templateUrl:'./grupos-horarios.page.html',styleUrls:['./grupos-horarios.page.scss'],
  imports: [SiteFooterComponent, CommonModule,FormsModule,RouterLink,IonHeader,IonToolbar,IonTitle,IonContent,IonButton,IonItem,IonInput,IonSelect,IonSelectOption]
})
export class GruposHorariosPage implements OnInit {
  readonly nombreGrupoOriginal = nombreGrupoOriginal;
  readonly nombresGruposOriginales = nombresGruposOriginales;
  limitarControlInscripcion(event:any):void { const valor=String(event.detail.value ?? "").replace(/\D/g, "").slice(0,6); this.inscripcion.n_control=valor; if(event.target.value!==valor)event.target.value=valor; }
  alumnosInscripcion:any[]=[]; inscripcionesAutorizadas:any[]=[]; inscripcion={n_control:'',id_grupo:'',id_materia:0};
  // Alta rápida: seleccionar estudiante y materias del mismo grupo, una sola confirmación.
  busquedaAlumno=''; mostrarSugerencias=false; grupoLote=''; materiasLote:number[]=[];
  resultadosBusquedaAlumno:any[]=[];
  // Catálogo completo (incluye materias compartidas por distintas retículas).
  materiasReticulas:any[]=[];
  buscandoAlumnos=false; busquedaAlumnoCompletada=false; errorBusquedaAlumno='';
  private temporizadorBusquedaAlumno: ReturnType<typeof setTimeout> | null=null;
  private versionBusquedaAlumno=0;
  // Sugerencia de grupo calculada en PHP según carrera, retícula y semestre.
  gruposRecomendados:any[]=[]; buscandoGrupoRecomendado=false;
  textoGrupoRecomendado=''; errorGrupoRecomendado='';
  private versionGrupoRecomendado=0;
  private sugerenciaValidadaServidor=false;
  private grupoCambiadoPorAdministrador=false;
  ultimaAccion=''; consultandoInscripciones=false;

  carreraArea:Record<string,number>={};
  paqueteReinscripcion:any[]=[]; periodoReinscripcion=''; motivoReinscripcion='';
  grupos:any[]=[]; horarios:any[]=[]; materias:any[]=[]; docentes:any[]=[]; salones:any[]=[]; edificios:any[]=[];
  esquemaListo=false; columnasFaltantes:string[]=[]; nuevoEdificio={nombre_edificio:'',ubicacion:''}; nuevoSalon={tipo_salon:'',piso:0,fk_edificio:0};
  nuevo={id_grupo:'',capacidad:30,estatus:'activo',fk_materia:0,fk_docente:0,fk_salon:0,id_catalogo:0};
  get horariosNuevoGrupo():any[]{const m=this.materias.find(x=>Number(x.id_materia)===Number(this.nuevo.fk_materia));return this.catalogoHorarios.filter(h=>Number(h.horas)===Number(m?.creditos));}
  get nuevoGrupoValido():boolean{return this.esquemaListo && /^[A-Z0-9-]{1,10}$/.test(this.nuevo.id_grupo.trim().toUpperCase()) && this.capacidadValida && !!this.nuevo.fk_materia && !!this.nuevo.fk_docente && !!this.nuevo.fk_salon && this.horariosNuevoGrupo.some(h=>Number(h.id_catalogo)===Number(this.nuevo.id_catalogo));}
  cupoActual=30;
  oferta={id_grupo:'',fk_materia:0,fk_docente:0,fk_salon:0,reemplazar:false};
  semana:Dia[]=['Lunes','Martes','Miércoles','Jueves','Viernes','Sábado'].map(d=>({dia_semana:d,horas:0,hora_inicio:'08:00'}));
  catalogoHorarios:any[]=[]; idCatalogo=0;
  semanaCatalogo:Dia[]= ['Lunes','Martes','Miércoles','Jueves','Viernes','Sábado'].map(d=>({dia_semana:d,horas:0,hora_inicio:'08:00'}));
  totalSugerido=4; inicioCatalogo='08:00'; patronElegido='LM'; personalizarCatalogo=false;
  buscarCatalogo=''; filtroHorasCatalogo=0; ultimoHorarioCatalogo=0;
  private get patronesCatalogo():{codigo:string;nombre:string;dias:number[]}[]{
    const patrones=[
      {codigo:'LM',nombre:'Lunes y miércoles',dias:[0,2]},
      {codigo:'MJ',nombre:'Martes y jueves',dias:[1,3]},
      {codigo:'LMV',nombre:'Lunes, miércoles y viernes',dias:[0,2,4]},
      {codigo:'MJV',nombre:'Martes, jueves y viernes',dias:[1,3,4]},
      {codigo:'VS',nombre:'Viernes y sábado',dias:[4,5]},
      {codigo:'LMS',nombre:'Lunes, miércoles y sábado',dias:[0,2,5]},
      {codigo:'MJS',nombre:'Martes, jueves y sábado',dias:[1,3,5]},
      {codigo:'S',nombre:'Solo sábado',dias:[5]}
    ];
    return patrones.filter(p=>p.dias.length*4>=this.totalSugerido);
  }
  get opcionesCatalogo():{codigo:string;nombre:string;horas:number[]}[]{
    return this.patronesCatalogo.map(p=>({codigo:p.codigo,nombre:p.nombre,horas:p.dias.map((_,i)=>Math.floor(this.totalSugerido/p.dias.length)+(i<this.totalSugerido%p.dias.length?1:0))}));
  }
  patronCatalogo(codigo:string):void{
    const patron=this.patronesCatalogo.find(p=>p.codigo===codigo)||this.patronesCatalogo[0];
    this.patronElegido=patron.codigo;
    const horas=this.opcionesCatalogo.find(x=>x.codigo===patron.codigo)?.horas||[];
    this.semanaCatalogo.forEach((d,i)=>{d.horas=horas[patron.dias.indexOf(i)]||0;d.hora_inicio=this.inicioCatalogo;});
  }
  cambiarTotalCatalogo(n:number):void{this.totalSugerido=n;this.patronCatalogo(this.patronElegido);}
  cambiarInicioCatalogo():void{this.semanaCatalogo.forEach(d=>d.hora_inicio=this.inicioCatalogo);}
  alternarPersonalizacion():void{this.personalizarCatalogo=!this.personalizarCatalogo;if(!this.personalizarCatalogo)this.patronCatalogo(this.patronElegido);}
  get catalogoFiltrado():any[]{const q=this.buscarCatalogo.toLowerCase().trim();return this.catalogoHorarios.filter(h=>(!this.filtroHorasCatalogo||Number(h.horas)===this.filtroHorasCatalogo)&&(!q||(`${h.id_catalogo} ${this.etiquetaCatalogo(h)}`).toLowerCase().includes(q)));}
  get horarioDuplicado():any{if(!this.catalogoValido)return null;const actual=this.semanaCatalogo.filter(d=>d.horas>0).map(d=>`${d.dia_semana}|${d.hora_inicio}|${this.minutos(d.hora_inicio,d.horas)}`).sort().join(';');return this.catalogoHorarios.find(h=>(h.sesiones||[]).map((d:any)=>`${d.dia_semana}|${String(d.hora_inicio).slice(0,5)}|${String(d.hora_fin).slice(0,5)}`).sort().join(';')===actual);}
  usarHorarioCatalogo(h:any):void{if(!this.creditos||Number(h.horas)!==this.creditos)return;this.idCatalogo=Number(h.id_catalogo);this.elegirCatalogo();this.irASeccion('programacion');}
  get horasCatalogo():number{return this.semanaCatalogo.reduce((n,d)=>n+Number(d.horas||0),0);}
  get catalogoCompatible():any[]{return this.catalogoHorarios.filter(h=>Number(h.horas)===this.creditos);}
  etiquetaCatalogo(h:any):string{return (h.sesiones||[]).map((d:any)=>`${d.dia_semana} ${d.hora_inicio}–${d.hora_fin}`).join(' · ');}
  get catalogoValido():boolean{return this.horasCatalogo>0 && this.semanaCatalogo.every(d=>!d.horas||(/^([01]\d|2[0-3]):[0-5]\d$/.test(d.hora_inicio)&&!!this.minutos(d.hora_inicio,Number(d.horas))));}
  registrarCatalogo():void{if(!this.catalogoValido)return;this.enviar('registrarCatalogoHorario',{sesiones:this.semanaCatalogo.filter(d=>d.horas>0).map(d=>({dia_semana:d.dia_semana,hora_inicio:d.hora_inicio,hora_fin:this.minutos(d.hora_inicio,Number(d.horas))}))});}
  eliminarCatalogo(h:any):void{if(Number(h.usos)>0)return;if(confirm('¿Eliminar este horario del catálogo?'))this.enviar('eliminarCatalogoHorario',{id_catalogo:h.id_catalogo});}
  elegirCatalogo():void{this.limpiarHoras();const h=this.catalogoCompatible.find(x=>Number(x.id_catalogo)===Number(this.idCatalogo));if(!h)return;for(const ses of h.sesiones){const dia=this.semana.find(d=>d.dia_semana===ses.dia_semana);if(dia){dia.hora_inicio=ses.hora_inicio;const [a,b]=ses.hora_inicio.split(':').map(Number);const [c,e]=ses.hora_fin.split(':').map(Number);dia.horas=(60*(c-a)+e-b)/60;}}this.refresh();}
  dias=['Lunes','Martes','Miércoles','Jueves','Viernes','Sábado'];
  mensaje='';error='';cargando=false;guardando=false;mostrarTodo=false;accionEnCurso='';ultimaOperacionIntentada='';
  seccionActiva:'infraestructura'|'grupos'|'programacion'|'horario'|'inscripciones'|'catalogo'='infraestructura';
  irASeccion(seccion:'infraestructura'|'grupos'|'programacion'|'horario'|'inscripciones'|'catalogo'):void{
    this.seccionActiva=seccion;
    // La página permanece en /grupos-horarios: la navegación es un desplazamiento local.
    setTimeout(()=>document.getElementById(seccion)?.scrollIntoView({behavior:'smooth',block:'start'}),0);
  }
  private pendientes=0;private carga=0;
  constructor(private http:HttpClient,private cdr:ChangeDetectorRef,private destroyRef:DestroyRef){
    this.destroyRef.onDestroy(()=>{
      if(this.temporizadorBusquedaAlumno!==null)clearTimeout(this.temporizadorBusquedaAlumno);
      this.versionBusquedaAlumno++;
      this.versionGrupoRecomendado++;
    });
  }
  private primeraEntrada=true;
  ngOnInit():void{this.patronCatalogo(this.patronElegido);this.cargar();}
  ionViewWillEnter():void{if(this.primeraEntrada){this.primeraEntrada=false;return;}this.cargar();}
  private refresh():void{this.cdr.markForCheck();queueMicrotask(()=>{if(!this.destroyRef.destroyed)this.cdr.detectChanges();});}
  private url():string{
    const server=sessionStorage.getItem('ambar_servidor')||(Capacitor.getPlatform()==='android'?'10.0.2.2':'localhost');
    return `http://${server.trim()}/api_ionic/registro.php`;
  }
  private headers():HttpHeaders{
    let token='';try{token=JSON.parse(sessionStorage.getItem('ambar_sesion')||'{}').token||'';}catch{}
    return new HttpHeaders({Authorization:`Bearer ${token}`});
  }
  private errorMsg(e:any):string{
    const raw=e?.error;
    let body:any=raw;
    if(typeof raw==='string'){try{body=JSON.parse(raw);}catch{body=null;}}
    if(body?.mensaje)return String(body.mensaje);
    if(body?.message && e?.status!==0)return String(body.message);
    if(e?.name==='TimeoutError')return 'El servidor tardó demasiado en responder. Comprueba la operación en el catálogo antes de intentarla otra vez.';
    if(e?.status===401||e?.status===403)return 'Tu sesión venció o no tienes permisos de Administración. Vuelve a iniciar sesión.';
    if(e?.status===0)return 'No fue posible conectar con el servicio. Comprueba la conexión.';
    if(e?.status===500)return 'No se confirmó el guardado. Consulta los registros antes de volver a intentarlo.';
    return `No se pudo completar la operación (HTTP ${e?.status ?? 'desconocido'}). No intentes guardarla nuevamente sin comprobar los datos.`;
  }
  private consultar(accion:string,alRecibir:(r:any)=>void,actual:number):void{
    this.http.post<any>(this.url(),{accion},{headers:this.headers()}).pipe(timeout(20000)).subscribe({
      next:r=>{recibirEtiquetasGrupos(r);
        if(actual!==this.carga)return;
        if(r?.status==='success')alRecibir(r);
        else this.error=r?.mensaje||'No se pudo cargar el catálogo.';
        this.pendientes--;this.cargando=this.pendientes>0;this.refresh();
      },
      error:e=>{
        if(actual!==this.carga)return;
        this.error=this.errorMsg(e);this.pendientes--;this.cargando=this.pendientes>0;this.refresh();
      }
    });
  }
  cargar():void{
    this.cargando=true;this.pendientes=6;const id=++this.carga;this.refresh();
    this.consultar('listarOrganizacionGrupos',r=>{this.grupos=r.grupos||[];this.horarios=r.horarios||[];this.esquemaListo=r.esquema_listo===true;this.columnasFaltantes=r.columnas_faltantes||[];this.proponerGrupoLocal();},id);
    this.consultar('listarMaterias',r=>{this.materiasReticulas=r.materias||[];this.materias=[...new Map(this.materiasReticulas.map((m:any)=>[Number(m.id_materia),m])).values()];this.proponerGrupoLocal();},id);
    this.consultar('listarDocentes',r=>{this.docentes=r.docentes||[];this.carreraArea=r.carrera_area||{};},id);
    this.consultar('listarSalones',r=>{this.salones=r.salones||[];},id);
    this.consultar('listarCatalogoHorarios',r=>{this.catalogoHorarios=r.catalogo||[];},id);
    this.consultar('listarEdificios',r=>{this.edificios=r.edificios||[];},id);
    this.actualizarInscripciones(id);
  }
  // Solo actualiza la lista que cambió. No recarga materias, salones, horarios ni docentes.
  private actualizarInscripciones(idCarga?:number):void{
    this.consultandoInscripciones=true;this.refresh();
    this.http.post<any>(this.url(),{accion:'tp_inscripcionesAdmin'},{headers:this.headers()}).pipe(timeout(20000)).subscribe({
      next:r=>{recibirEtiquetasGrupos(r);
        if(idCarga!==undefined && idCarga!==this.carga)return;
        this.consultandoInscripciones=false;
        if(r?.status==='success')this.inscripcionesAutorizadas=r.inscripciones||[];
        else this.error=r?.mensaje||'No fue posible actualizar las listas de alumnos.';
        this.refresh();
      },
      error:e=>{
        if(idCarga!==undefined && idCarga!==this.carga)return;
        this.consultandoInscripciones=false;
        this.error='La inscripción pudo haberse guardado, pero no fue posible actualizar la lista: '+this.errorMsg(e);
        this.refresh();
      }
    });
  }
  private actualizarOrganizacion():void{
    this.actualizarCatalogo('listarCatalogoHorarios',r=>{this.catalogoHorarios=r.catalogo||[];});
    const id=this.carga;
    this.http.post<any>(this.url(),{accion:'listarOrganizacionGrupos'},{headers:this.headers()}).pipe(timeout(20000)).subscribe({
      next:r=>{recibirEtiquetasGrupos(r);
        if(id!==this.carga)return;
        if(r?.status==='success'){
          this.grupos=r.grupos||[];this.horarios=r.horarios||[];
          this.esquemaListo=r.esquema_listo===true;
          this.columnasFaltantes=r.columnas_faltantes||[];
        }else this.error=r?.mensaje||'No se pudo actualizar el horario. Comprueba los datos antes de volver a guardar.';
        this.refresh();
      },
      error:e=>{if(id===this.carga){this.error='No se pudo recargar el horario: '+this.errorMsg(e);this.refresh();}}
    });
  }
  private actualizarCatalogo(accion:string,asignar:(r:any)=>void):void{
    this.http.post<any>(this.url(),{accion},{headers:this.headers()}).pipe(timeout(20000)).subscribe({
      next:r=>{recibirEtiquetasGrupos(r);if(r?.status==='success')asignar(r);else this.error=r?.mensaje||'No se pudo actualizar el catálogo.';this.refresh();},
      error:e=>{this.error=this.errorMsg(e);this.refresh();}
    });
  }
  get alumnosEncontrados():any[]{
    return this.resultadosBusquedaAlumno;
  }
  /**
   * Propuesta inmediata usando los catálogos ya cargados. No constituye autorización.
   * PHP verificará retícula real, Kárdex, cupo, requisitos y empalmes al guardar.
   */
  private proponerGrupoLocal():void{
    const alumno=this.alumnosInscripcion[0];
    if(!alumno || this.sugerenciaValidadaServidor || !this.inscripcion.n_control)return;
    if(!this.horarios.length || !this.materiasReticulas.length)return;
    const carrera=Number(alumno.fk_carrera),semestre=Number(alumno.semestre_actual);
    const codigoPorCarrera:Record<number,string>={9101:'MEC',9102:'ELE',9103:'ELC',9104:'TIC',9105:'LOG',9106:'IND',9107:'GES'};
    const grupos=new Map<string,{id_grupo:string;materias_sugeridas:number[];afinidad:number;del_semestre:number}>();
    const inscritos=new Set(this.inscripcionesAutorizadas.filter((s:any)=>String(s.fk_alumno)===this.inscripcion.n_control).map((s:any)=>Number(s.id_materia)));
    for(const oferta of this.ofertasInscripcion){
      const id=String(oferta.fk_grupo),materia=Number(oferta.fk_materia);
      const grupo=this.grupos.find(g=>String(g.id_grupo)===id);
      if(!grupo || String(grupo.estatus||'').toLowerCase()!=='activo')continue;
      const prefijo=/^TP(MEC|ELE|ELC|TIC|LOG|IND|GES)1[1-6]$/.exec(id);
      if(prefijo && prefijo[1]!==codigoPorCarrera[carrera])continue;
      const planes=this.materiasReticulas.filter((m:any)=>Number(m.id_materia)===materia && Number(m.fk_carrera)===carrera && Number(m.semestre)<=semestre);
      // Sin Kárdex no podemos dar por cumplido un prerrequisito: no se propone automáticamente.
      if(!planes.some((m:any)=>Number(m.fk_prerrequisito||0)===0) || inscritos.has(materia))continue;
      if(!grupos.has(id))grupos.set(id,{id_grupo:id,materias_sugeridas:[],afinidad:prefijo?1:0,del_semestre:0});
      const r=grupos.get(id)!;
      if(r.materias_sugeridas.includes(materia))continue;
      r.materias_sugeridas.push(materia);
      if(planes.some((m:any)=>Number(m.semestre)===semestre))r.del_semestre++;
    }
    const opciones=[...grupos.values()].filter(g=>g.materias_sugeridas.length)
      .sort((a,b)=>b.del_semestre-a.del_semestre || b.afinidad-a.afinidad || b.materias_sugeridas.length-a.materias_sugeridas.length || a.id_grupo.localeCompare(b.id_grupo));
    if(!opciones.length){
      if(!this.grupoLote)this.textoGrupoRecomendado='No se encontró una propuesta local. Puedes elegir un grupo manualmente; PHP validará los requisitos.';
      return;
    }
    // No reemplazar una selección que el administrador ya modificó.
    const anterior=this.grupoLote;
    this.gruposRecomendados=opciones;
    if(!anterior){
      this.grupoLote=opciones[0].id_grupo;
      this.materiasLote=[...opciones[0].materias_sugeridas];
    }
    this.textoGrupoRecomendado='Grupo sugerido provisionalmente a partir de la oferta cargada. La inscripción todavía NO está autorizada; PHP comprobará todos los requisitos al guardar.';
    this.refresh();
  }
  elegirAlumno(a:any):void{
    const nControl=String(a.n_control);
    this.inscripcion.n_control=nControl;
    this.alumnosInscripcion=[a];
    this.busquedaAlumno=`${nControl} · ${a.nombres} ${a.apellido_paterno} ${a.apellido_materno}`;
    this.mostrarSugerencias=false;
    this.resultadosBusquedaAlumno=[];
    this.errorBusquedaAlumno='';
    this.paqueteReinscripcion=[];this.periodoReinscripcion='';this.motivoReinscripcion='';
    this.grupoLote='';this.materiasLote=[];
    this.gruposRecomendados=[];this.textoGrupoRecomendado='';this.errorGrupoRecomendado='';
    this.sugerenciaValidadaServidor=false;
    this.grupoCambiadoPorAdministrador=false;
    const version=++this.versionGrupoRecomendado;
    // El grupo se propone de inmediato sin bloquear el formulario esperando la red.
    this.proponerGrupoLocal();
    this.buscandoGrupoRecomendado=true;
    this.http.post<any>(this.url(),{accion:'sugerirGrupoInscripcion',n_control:nControl},
      {headers:this.headers()}).pipe(timeout(20000)).subscribe({
        next:r=>{recibirEtiquetasGrupos(r);
          if(version!==this.versionGrupoRecomendado || this.destroyRef.destroyed)return;
          this.buscandoGrupoRecomendado=false;
          if(r?.status==='success'){
            this.sugerenciaValidadaServidor=true;
            this.errorGrupoRecomendado='';
            this.gruposRecomendados=r.grupos||[];
            this.paqueteReinscripcion=(r.paquete||[]).map((x:any)=>({...x,seleccionada:true}));
            this.periodoReinscripcion=r.periodo||'';this.motivoReinscripcion=r.motivo_paquete||'';
            const elegido=String(r.id_grupo_recomendado||'');
            const sugerido=this.gruposRecomendados.find(g=>String(g.id_grupo)===elegido);
            if(sugerido){
              if(!this.grupoCambiadoPorAdministrador){
                this.grupoLote=elegido;
                this.materiasLote=(sugerido.materias_sugeridas||[]).map(Number);
              }
              this.textoGrupoRecomendado=this.grupoCambiadoPorAdministrador
                ?'El servidor respondió. Conservamos el grupo que elegiste manualmente; PHP validará esa elección al inscribir.'
                :'Grupo '+elegido+' recomendado por el servidor. Puedes revisarlo y cambiarlo; el alta se valida nuevamente al guardar.';
            }else{
              if(!this.grupoCambiadoPorAdministrador){this.grupoLote='';this.materiasLote=[];}
              this.textoGrupoRecomendado=r.mensaje_sugerencia||'No se encontró un grupo compatible. Revisa la oferta académica.';
            }
          }else this.errorGrupoRecomendado=r?.mensaje||'No se pudo verificar la recomendación.';
          this.refresh();
        },
        error:e=>{
          if(version!==this.versionGrupoRecomendado || this.destroyRef.destroyed)return;
          this.buscandoGrupoRecomendado=false;
          if(this.grupoLote){
            this.errorGrupoRecomendado='';
            this.textoGrupoRecomendado='Se propuso un grupo con la oferta cargada. La verificación automática del servidor tardó demasiado; revisa las materias antes de confirmar. PHP validará retícula, cupo y empalmes al inscribir.';
          }else{
            this.errorGrupoRecomendado=this.errorMsg(e)+' Puedes elegir un grupo manualmente.';
          }
          this.refresh();
        }
      });
    this.refresh();
  }
  buscarAlumnoCambiado():void{
    this.mostrarSugerencias=true;
    // Un cambio en la búsqueda invalida la selección previa.
    this.inscripcion.n_control='';
    this.alumnosInscripcion=[];
    this.paqueteReinscripcion=[];this.periodoReinscripcion='';this.motivoReinscripcion='';
    this.grupoLote='';this.materiasLote=[];
    this.gruposRecomendados=[];this.buscandoGrupoRecomendado=false;
    this.sugerenciaValidadaServidor=false;
    this.textoGrupoRecomendado='';this.errorGrupoRecomendado='';
    ++this.versionGrupoRecomendado;
    this.resultadosBusquedaAlumno=[];
    this.errorBusquedaAlumno='';
    this.busquedaAlumnoCompletada=false;
    if(this.temporizadorBusquedaAlumno!==null){
      clearTimeout(this.temporizadorBusquedaAlumno);
      this.temporizadorBusquedaAlumno=null;
    }
    const version=++this.versionBusquedaAlumno;
    const buscar=this.busquedaAlumno.trim();
    if(buscar.length<2 && !/^\d$/.test(buscar)){this.buscandoAlumnos=false;this.refresh();return;}
    this.buscandoAlumnos=true;
    this.temporizadorBusquedaAlumno=setTimeout(()=>{
      this.temporizadorBusquedaAlumno=null;
      this.http.post<any>(this.url(),{accion:'buscarAlumnoInscripcion',buscar},
        {headers:this.headers()}).pipe(timeout(12000)).subscribe({
          next:r=>{recibirEtiquetasGrupos(r);
            if(version!==this.versionBusquedaAlumno || this.destroyRef.destroyed)return;
            this.buscandoAlumnos=false;
            if(r?.status==='success'){
              this.resultadosBusquedaAlumno=r.alumnos||[];
              this.busquedaAlumnoCompletada=true;
              const exacto=/^\d{1,6}$/.test(buscar)?this.resultadosBusquedaAlumno.find(a=>String(a.n_control)===buscar):null;
              if(exacto)this.elegirAlumno(exacto);
            }else this.errorBusquedaAlumno=r?.mensaje||'No se pudo consultar el catálogo de alumnos.';
            this.refresh();
          },
          error:e=>{
            if(version!==this.versionBusquedaAlumno || this.destroyRef.destroyed)return;
            this.buscandoAlumnos=false;
            this.errorBusquedaAlumno=this.errorMsg(e);
            this.refresh();
          }
        });
    },300);
    this.refresh();
  }
  get gruposConOferta():string[]{
    const todos=[...new Set(this.ofertasInscripcion.map(h=>String(h.fk_grupo)))].sort();
    if(!this.inscripcion.n_control)return todos;
    const recomendados=this.gruposRecomendados.map(g=>String(g.id_grupo)).filter(g=>todos.includes(g));
    return [...recomendados,...todos.filter(g=>!recomendados.includes(g))];
  }
  esGrupoRecomendado(grupo:string):boolean{
    return this.gruposRecomendados.some(g=>String(g.id_grupo)===grupo);
  }
  get materiasDelGrupoLote():any[]{
    const seen=new Set<number>();
    return this.ofertasInscripcion.filter(h=>{
      const m=Number(h.fk_materia);
      if(String(h.fk_grupo)!==this.grupoLote || seen.has(m))return false;
      seen.add(m);return true;
    });
  }
  elegirGrupoLote():void{
    this.grupoCambiadoPorAdministrador=true;
    const sugerido=this.gruposRecomendados.find(g=>String(g.id_grupo)===this.grupoLote);
    // Al cambiar de grupo, no marcar asignaturas incompatibles por defecto.
    this.materiasLote=sugerido
      ?(sugerido.materias_sugeridas||[]).map(Number)
      :this.inscripcion.n_control?[]:this.materiasDelGrupoLote.map(h=>Number(h.fk_materia));
    this.textoGrupoRecomendado=sugerido
      ?(this.sugerenciaValidadaServidor?'Grupo '+this.grupoLote+' recomendado por el servidor. Revisa las materias antes de inscribir.':'Grupo '+this.grupoLote+' sugerido provisionalmente. El servidor comprobará todos los requisitos al inscribir.')
      :this.grupoLote?'Este grupo no fue recomendado automáticamente. Selecciona las materias con cuidado; el servidor comprobará los requisitos.':'';
    this.refresh();
  }
  estaEnLote(id:number):boolean{return this.materiasLote.includes(Number(id));}
  alternarMateriaLote(id:number,marcada:boolean):void{
    const materia=Number(id);
    this.materiasLote=marcada?[...new Set([...this.materiasLote,materia])]:this.materiasLote.filter(v=>v!==materia);
    this.refresh();
  }
  inscribirLote():void{
    this.ultimaOperacionIntentada='tp_inscribirAlumnoAdminLote';
    if(this.guardando)return;
    this.error='';this.mensaje='';
    const control=this.inscripcion.n_control.trim();
    if(!this.alumnosInscripcion.some(a=>String(a.n_control)===control)){
      this.error='Selecciona primero un alumno de la lista de resultados.';this.refresh();return;
    }
    const validas=new Set(this.materiasDelGrupoLote.map(h=>Number(h.fk_materia)));
    const materias=[...new Set(this.materiasLote.map(Number))];
    if(!this.grupoLote || !materias.length || materias.some(id=>!validas.has(id))){
      this.error='Selecciona un grupo y al menos una materia programada.';this.refresh();return;
    }
    this.enviar('tp_inscribirAlumnoAdminLote',{n_control:control,id_grupo:this.grupoLote,materias});
  }
  get horarioSinCambios():boolean{
    const prev=this.horarioMateriaActual;
    if(!prev.length)return false;
    if(prev.some(h=>Number(h.fk_docente)!==Number(this.oferta.fk_docente)||Number(h.fk_salon)!==Number(this.oferta.fk_salon)))return false;
    const actual=this.semana.filter(d=>Number(d.horas)>0).map(d=>`${d.dia_semana}|${d.hora_inicio}|${this.minutos(d.hora_inicio,Number(d.horas))}`).sort();
    const viejo=prev.map(h=>`${h.dia_semana}|${String(h.hora_inicio).slice(0,5)}|${String(h.hora_fin).slice(0,5)}`).sort();
    return actual.length===viejo.length && actual.every((v,i)=>v===viejo[i]);
  }
  get ofertasInscripcion():any[]{
    const found=new Map<string,any>();
    for(const h of this.horarios){if(!Number(h.fk_materia)||!Number(h.fk_docente))continue;const k=String(h.fk_grupo)+'|'+String(h.fk_materia);if(!found.has(k))found.set(k,h);}
    return [...found.values()].sort((a,b)=>String(a.fk_grupo).localeCompare(String(b.fk_grupo)));
  }
  get inscripcionesGrupo():any[]{return this.inscripcionesAutorizadas.filter(x=>String(x.fk_grupo)===this.inscripcion.id_grupo && Number(x.id_materia)===Number(this.inscripcion.id_materia));}
  seleccionarOfertaInscripcion(value:string):void{const [grupo,materia]=value.split('|');this.inscripcion.id_grupo=grupo||'';this.inscripcion.id_materia=Number(materia)||0;}
  get grupoSeleccionado():any{return this.grupos.find(g=>g.id_grupo===this.oferta.id_grupo);}
  get materiaSeleccionada():any{return this.materias.find(m=>Number(m.id_materia)===Number(this.oferta.fk_materia));}
  nombreMateriaCarga(id:number):string{return this.materias.find(m=>Number(m.id_materia)===Number(id))?.nombre_materia||this.horarios.find(h=>Number(h.fk_materia)===Number(id))?.nombre_materia||'Materia '+id;}
  get paqueteSeleccionado():any[]{return this.paqueteReinscripcion.filter(x=>x.seleccionada);}
  confirmarReinscripcion():void{
    if(this.guardando||this.buscandoGrupoRecomendado||!this.inscripcion.n_control||!this.periodoReinscripcion||!this.paqueteSeleccionado.length)return;
    this.enviar('tp_confirmarReinscripcion',{n_control:this.inscripcion.n_control,periodo:this.periodoReinscripcion,materias:this.paqueteSeleccionado.map(x=>({id_grupo:x.id_grupo,id_materia:x.id_materia}))});
  }
  get docentesSugeridos():any[]{
    if(this.cargando||!this.esquemaListo||!this.oferta.id_grupo||!this.oferta.fk_materia||!this.idCatalogo||this.horasProgramadas!==this.creditos)return [];
    const areas=new Set(this.materiasReticulas.filter(m=>Number(m.id_materia)===Number(this.oferta.fk_materia)).map(m=>Number(this.carreraArea[String(m.fk_carrera)]||0)).filter(a=>a>0));
    if(!areas.size)return [];
    const sesiones=this.semana.filter(d=>d.horas>0);
    const minutos=(h:string)=>{const [a,b]=String(h).split(':').map(Number);return a*60+b;};
    return this.docentes.filter(d=>areas.has(Number(d.fk_area))&&Number(d.horas_docencia_vigentes)>0).map(d=>{
      const horarios=this.horarios.filter(h=>Number(h.fk_docente)===Number(d.id_docente)&&!(this.oferta.reemplazar&&String(h.fk_grupo)===this.oferta.id_grupo&&Number(h.fk_materia)===Number(this.oferta.fk_materia)));
      const carga=horarios.reduce((n,h)=>n+(minutos(h.hora_fin)-minutos(h.hora_inicio))/60,0);
      const empalme=horarios.some(h=>sesiones.some(dia=>dia.dia_semana===h.dia_semana&&minutos(dia.hora_inicio)<minutos(h.hora_fin)&&minutos(dia.hora_inicio)+dia.horas*60>minutos(h.hora_inicio)));
      return {...d,carga,empalme,disponibles:Number(d.horas_docencia_vigentes)-carga};
    }).filter(d=>!d.empalme&&d.disponibles>=this.creditos).sort((a,b)=>b.disponibles-a.disponibles||a.carga-b.carga).slice(0,5);
  }
  elegirDocenteSugerido(d:any):void{if(!this.guardando)this.oferta.fk_docente=Number(d.id_docente);}
  get creditos():number{return Number(this.materiaSeleccionada?.creditos||0);}
  get horasProgramadas():number{return this.semana.reduce((n,s)=>n+Number(s.horas||0),0);}
  get horariosDelGrupo():any[]{return this.horarios.filter(h=>String(h.fk_grupo)===this.oferta.id_grupo);}
  get materiasDelGrupo():any[]{
    const map=new Map<number,any>();for(const h of this.horariosDelGrupo){
      const id=Number(h.fk_materia);if(id<=0)continue;if(!map.has(id))map.set(id,{...h,sesiones:0});map.get(id).sesiones++;
    }return [...map.values()].sort((a,b)=>String(a.nombre_materia).localeCompare(String(b.nombre_materia),'es'));
  }
  get horarioMateriaActual():any[]{return this.horariosDelGrupo.filter(h=>Number(h.fk_materia)===Number(this.oferta.fk_materia));}
  get horarioOrdenado():any[]{
    const dia=(v:string)=>this.dias.indexOf(v);
    return [...this.horariosDelGrupo].sort((a,b)=>dia(a.dia_semana)-dia(b.dia_semana)||String(a.hora_inicio).localeCompare(String(b.hora_inicio)));
  }
  get horariosSinVincular():any[]{return this.horariosDelGrupo.filter(h=>!Number(h.fk_materia)||!Number(h.fk_docente));}
  get horariosConMateria():any[]{return this.horarioOrdenado.filter(h=>Number(h.fk_materia)>0&&Number(h.fk_docente)>0);}
  get horarioVisible():any[]{return this.mostrarTodo?this.horarios:this.horarioOrdenado;}
  /** Advertencia inmediata; el servidor repite esta validación dentro de una transacción. */
  get avisoEmpalmeSemana():string{
    if(!this.oferta.id_grupo || !this.oferta.fk_materia || !this.oferta.fk_docente || !this.oferta.fk_salon)return '';
    for(const dia of this.semana.filter(d=>Number(d.horas)>0)){
      const fin=this.minutos(dia.hora_inicio,Number(dia.horas));
      if(!fin)return 'La hora final no es válida.';
      for(const existente of this.horarios){
        if(existente.dia_semana!==dia.dia_semana)continue;
        if(this.oferta.reemplazar && String(existente.fk_grupo)===this.oferta.id_grupo && Number(existente.fk_materia)===Number(this.oferta.fk_materia))continue;
        const inicioPrevio=String(existente.hora_inicio||'').slice(0,5);
        const finPrevio=String(existente.hora_fin||'').slice(0,5);
        if(dia.hora_inicio>=finPrevio || fin<=inicioPrevio)continue;
        if(String(existente.fk_grupo)===this.oferta.id_grupo)return `El grupo ${this.oferta.id_grupo} ya tiene clase el ${dia.dia_semana} de ${inicioPrevio} a ${finPrevio}.`;
        if(Number(existente.fk_docente)===Number(this.oferta.fk_docente))return `El docente ya tiene clase el ${dia.dia_semana} de ${inicioPrevio} a ${finPrevio}.`;
        if(Number(existente.fk_salon)===Number(this.oferta.fk_salon))return `El salón está ocupado el ${dia.dia_semana} de ${inicioPrevio} a ${finPrevio}.`;
      }
    }
    return '';
  }
  get puedeGuardarSemana():boolean{
    return this.esquemaListo && !!this.idCatalogo && !!this.oferta.id_grupo && !!this.oferta.fk_materia &&
      !!this.oferta.fk_docente && !!this.oferta.fk_salon &&
      this.horasProgramadas === this.creditos && this.creditos > 0 &&
      !this.avisoEmpalmeSemana && !this.horarioSinCambios && (this.horarioMateriaActual.length === 0 || this.oferta.reemplazar) && !this.guardando;
  }
  get patronesDisponibles():{codigo:string;etiqueta:string;horas:number[]}[]{
    const c=this.creditos;
    if(c===4)return [{codigo:'LM',etiqueta:'Lunes y miércoles',horas:[2,2]},{codigo:'MJ',etiqueta:'Martes y jueves',horas:[2,2]},{codigo:'LMV',etiqueta:'Lunes, miércoles y viernes',horas:[2,1,1]}];
    if(c===5)return [{codigo:'LMV',etiqueta:'Lunes, miércoles y viernes',horas:[2,2,1]},{codigo:'MJV',etiqueta:'Martes, jueves y viernes',horas:[2,2,1]},{codigo:'LM',etiqueta:'Lunes y miércoles',horas:[3,2]},{codigo:'MJ',etiqueta:'Martes y jueves',horas:[3,2]}];
    if(c===6)return [{codigo:'LMV',etiqueta:'Lunes, miércoles y viernes',horas:[2,2,2]},{codigo:'MJV',etiqueta:'Martes, jueves y viernes',horas:[2,2,2]},{codigo:'LM',etiqueta:'Lunes y miércoles',horas:[3,3]},{codigo:'MJ',etiqueta:'Martes y jueves',horas:[3,3]}];
    return [];
  }
  get capacidadValida():boolean{return Number.isInteger(Number(this.nuevo.capacidad))&&Number(this.nuevo.capacidad)>=1&&Number(this.nuevo.capacidad)<=30;}
  normalizarCapacidad():void{const v=Number(this.nuevo.capacidad);this.nuevo.capacidad=Number.isFinite(v)?Math.min(30,Math.max(1,Math.trunc(v))):30;this.refresh();}
  seleccionarGrupo():void{const g=this.grupoSeleccionado;this.idCatalogo=0;this.cupoActual=Number(g?.capacidad||30);this.oferta.fk_materia=Number(g?.fk_materia||0);this.oferta.fk_docente=Number(g?.fk_docente||0);this.oferta.fk_salon=Number(g?.fk_salon||0);this.oferta.reemplazar=false;this.limpiarHoras();if(this.oferta.fk_materia)this.elegirMateria();}
  elegirMateria():void{
    this.idCatalogo=0;
    this.oferta.reemplazar=false;
    this.limpiarHoras();
    const existentes=this.horarioMateriaActual;
    if(existentes.length){
      // Al editar una materia, mostrar su distribución guardada en vez de obligar a capturarla otra vez.
      this.oferta.fk_docente=Number(existentes[0].fk_docente);
      this.oferta.fk_salon=Number(existentes[0].fk_salon);
      for(const h of existentes){
        const dia=this.semana.find(s=>s.dia_semana===h.dia_semana);
        if(!dia)continue;
        const ini=String(h.hora_inicio).split(':').map(Number);
        const fin=String(h.hora_fin).split(':').map(Number);
        const duracion=(fin[0]*60+fin[1]-ini[0]*60-ini[1])/60;
        if(Number.isInteger(duracion)&&duracion>=1&&duracion<=4){
          dia.horas=duracion;
          dia.hora_inicio=String(h.hora_inicio).slice(0,5);
        }
      }
    } else {
      this.oferta.fk_docente=Number(this.grupoSeleccionado?.fk_docente||0);
      this.oferta.fk_salon=Number(this.grupoSeleccionado?.fk_salon||0);
    }
    this.refresh();
  }
  limpiarHoras():void{for(const d of this.semana){d.horas=0;d.hora_inicio='08:00';}}
  aplicarPatron(patron:string):void{
    const item=this.patronesDisponibles.find(p=>p.codigo===patron);if(!item)return;
    this.limpiarHoras();
    const dias=patron==='LM'||patron==='LMV'?['Lunes','Miércoles',...(patron==='LMV'?['Viernes']:[])]:patron==='MJ'?['Martes','Jueves']:['Martes','Jueves','Viernes'];
    dias.forEach((dia,i)=>{const s=this.semana.find(x=>x.dia_semana===dia);if(s)s.horas=item.horas[i];});
    this.refresh();
  }
  minutos(inicio:string,horas:number):string{
    const [h,m]=(inicio||'').split(':').map(Number);if(!Number.isFinite(h)||!Number.isFinite(m))return '';
    const fin=h*60+m+horas*60;if(fin>1439)return '';
    return `${String(Math.floor(fin/60)).padStart(2,'0')}:${String(fin%60).padStart(2,'0')}`;
  }
  enviar(accion:string,data:any):void{
    if(this.guardando)return;
    this.guardando=true;this.accionEnCurso=accion;this.ultimaOperacionIntentada=accion;this.error='';this.mensaje='';this.refresh();
    this.http.post<any>(this.url(),{accion,...data},{headers:this.headers()}).pipe(timeout(25000), finalize(()=>{this.guardando=false;this.accionEnCurso='';this.refresh();})).subscribe({
      next:r=>{recibirEtiquetasGrupos(r);
        this.guardando=false;this.accionEnCurso='';
        if(r?.status==='success'){
          this.mensaje=r.mensaje||'Guardado correctamente.';
          this.ultimaAccion=accion;
          if(accion==='registrarCatalogoHorario'||accion==='eliminarCatalogoHorario'){
            this.catalogoHorarios=r.catalogo||[];
            if(accion==='registrarCatalogoHorario'){this.ultimoHorarioCatalogo=Number(r.id_catalogo);this.buscarCatalogo='';this.filtroHorasCatalogo=0;}
            if(accion==='eliminarCatalogoHorario'&&Number(data.id_catalogo)===Number(this.idCatalogo)){this.idCatalogo=0;this.limpiarHoras();}
          }else if(accion==='crearGrupoOrganizacion'){
            this.oferta.id_grupo=String(this.nuevo.id_grupo).trim().toUpperCase();
            this.nuevo={id_grupo:'',capacidad:30,estatus:'activo',fk_materia:0,fk_docente:0,fk_salon:0,id_catalogo:0};
            this.actualizarOrganizacion();
          }else if(accion==='registrarEdificio'){
            this.nuevoEdificio={nombre_edificio:'',ubicacion:''};
            this.actualizarCatalogo('listarEdificios',v=>{this.edificios=v.edificios||[];});
          }else if(accion==='registrarSalon'){
            this.nuevoSalon={tipo_salon:'',piso:0,fk_edificio:this.nuevoSalon.fk_edificio};
            this.actualizarCatalogo('listarSalones',v=>{this.salones=v.salones||[];});
          }else if(accion==='guardarMateriaGrupoSemana'){
            this.oferta.reemplazar=false;
            this.actualizarOrganizacion();
          }else if(['actualizarCapacidadGrupo','vincularSesionAnterior','eliminarMateriaGrupoSemana','prepararEsquemaHorarios'].includes(accion)){
            if(accion==='prepararEsquemaHorarios')this.esquemaListo=true;
            this.actualizarOrganizacion();
          }else if(accion==='tp_inscribirAlumnoAdmin' || accion==='tp_inscribirAlumnoAdminLote' || accion==='tp_confirmarReinscripcion'){
            // Actualizar solo la matrícula, preservando la materia elegida y la posición de scroll.
            this.actualizarInscripciones();
            this.paqueteReinscripcion=[];this.motivoReinscripcion='Para una nueva propuesta, selecciona nuevamente al alumno.';
          }
        }else this.error=r?.mensaje||'El servidor rechazó la operación sin especificar el motivo.';
        this.refresh();
      },
      error:e=>{
        this.guardando=false;this.accionEnCurso='';
        this.error=this.errorMsg(e);this.refresh();
      }
    });
  }
  inscribirAlumno():void{
    this.ultimaOperacionIntentada='tp_inscribirAlumnoAdmin';
    this.error='';this.mensaje='';
    if(!this.inscripcion.n_control.trim()||!this.inscripcion.id_grupo||!this.inscripcion.id_materia)return;
    this.enviar('tp_inscribirAlumnoAdmin',{...this.inscripcion,n_control:this.inscripcion.n_control.trim()});
  }
  habilitarHorarios():void{
    if(this.esquemaListo)return;
    if(!confirm('¿Comprobar la disponibilidad de la programación académica?'))return;
    this.enviar('prepararEsquemaHorarios',{confirmacion:'HABILITAR-HORARIOS'});
  }
  crearEdificio():void{
    const nombre=this.nuevoEdificio.nombre_edificio.trim();
    if(!nombre){this.error='Escribe el nombre del edificio.';return;}
    this.enviar('registrarEdificio',{nombre_edificio:nombre,ubicacion:this.nuevoEdificio.ubicacion.trim()});
  }
  crearSalon():void{
    if(!this.nuevoSalon.tipo_salon.trim()||!this.nuevoSalon.fk_edificio){this.error='Selecciona edificio y escribe el nombre del salón.';return;}
    this.enviar('registrarSalon',this.nuevoSalon);
  }
  vincularSesion(h:any):void{
    if(!this.esquemaListo||!h?.id_horario||!this.oferta.fk_materia||!this.oferta.fk_docente){this.error='Elige materia y docente en la sección de asignaturas antes de vincular esta sesión.';return;}
    if(!confirm('¿Vincular esta sesión anterior a la materia y docente seleccionados? No se cambiarán los días, la hora ni el salón.'))return;
    this.enviar('vincularSesionAnterior',{id_horario:h.id_horario,fk_materia:this.oferta.fk_materia,fk_docente:this.oferta.fk_docente});
  }
  crearGrupo():void{
    const id=this.nuevo.id_grupo.trim().toUpperCase();
    if(!/^[A-Z0-9-]{1,10}$/.test(id)||!this.capacidadValida){this.error='Escribe una clave de hasta 10 caracteres y capacidad máxima de 30.';return;}
    if(this.grupos.some(g=>g.id_grupo===id)){this.error='La clave ya existe. Selecciona el grupo para consultar o editar su horario.';return;}
    if(!this.nuevoGrupoValido){this.error='Completa materia, docente, salón y horario compatible.';return;}
    this.enviar('crearGrupoOrganizacion',{...this.nuevo,id_grupo:id});
  }
  guardarCapacidad():void{
    const cupo=Number(this.cupoActual);if(!Number.isInteger(cupo)||cupo<1||cupo>30){this.error='La capacidad debe estar entre 1 y 30.';return;}
    this.enviar('actualizarCapacidadGrupo',{id_grupo:this.oferta.id_grupo,capacidad:cupo});
  }
  guardarSemana():void{
    this.ultimaOperacionIntentada='guardarMateriaGrupoSemana';
    this.error='';this.mensaje='';
    if(!this.esquemaListo){this.error='La programación académica no está disponible temporalmente.';return;}
    if(!this.oferta.id_grupo||!this.oferta.fk_materia||!this.oferta.fk_docente||!this.oferta.fk_salon){this.error='Selecciona grupo, materia, docente y salón.';return;}
    if(this.avisoEmpalmeSemana){this.error=this.avisoEmpalmeSemana;return;}
    if(this.horarioSinCambios){this.mensaje='Este horario ya está guardado; no hay cambios pendientes.';this.error='';this.refresh();return;}
    if(this.horarioMateriaActual.length && !this.oferta.reemplazar){this.error='Para actualizar una materia existente, confirma primero el reemplazo de su propio horario.';this.refresh();return;}
    const elegidas=this.semana.filter(d=>Number(d.horas)>0);
    if(!elegidas.length||elegidas.length>6||this.horasProgramadas!==this.creditos){this.error=`Las horas semanales deben sumar exactamente ${this.creditos} créditos.`;return;}
    const sesiones=elegidas.map(d=>({dia_semana:d.dia_semana,hora_inicio:d.hora_inicio,hora_fin:this.minutos(d.hora_inicio,Number(d.horas))}));
    if(sesiones.some(s=>!s.hora_fin)){this.error='Las sesiones deben terminar el mismo día. Revisa las horas de inicio.';return;}
    if(!this.idCatalogo){this.error='Selecciona un horario del catálogo.';return;}
    this.enviar('guardarMateriaGrupoSemana',{...this.oferta,id_catalogo:this.idCatalogo});
  }
  retirarMateria(m:any):void{
    if(!this.oferta.id_grupo||!m?.fk_materia)return;
    if(!confirm(`¿Quitar las sesiones de ${m.nombre_materia} del grupo ${this.oferta.id_grupo}? Las otras materias permanecen intactas.`))return;
    this.enviar('eliminarMateriaGrupoSemana',{id_grupo:this.oferta.id_grupo,fk_materia:m.fk_materia});
  }
}
