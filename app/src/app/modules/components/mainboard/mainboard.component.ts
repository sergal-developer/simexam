import { AfterViewInit, Component, EventEmitter, Input, OnInit, Output, ViewEncapsulation } from '@angular/core';
import { TranslateService } from '@ngx-translate/core';
import { LuIcons } from 'src/app/shared/data/constants/constants';
import { AttemptDTO, CatalogDTO, compareVersions, normalizeQuestionaryDTO, PermissionsDTO, QuestionaryDTO, SettingsDTO, TemplateFileDTO, UserDTO } from 'src/app/shared/data/entities/dtos';
import { Utils } from 'src/app/shared/data/utils/utils';
import { UxUtils } from 'src/app/shared/data/utils/uxUtils';
import { CommonServices } from 'src/app/shared/services/common.services';
import { AppStateStore } from 'src/app/shared/services/global.store.service';
import { UiServices } from 'src/app/shared/services/ui.services';

@Component({
  selector: 'mainboard',
  templateUrl: './mainboard.html',
  encapsulation: ViewEncapsulation.None,
})
export class MainboardComponent implements OnInit, AfterViewInit {
  @Output() onChange = new EventEmitter();
  @Input() selected: number = null;

  settings: SettingsDTO = null;
  profile: UserDTO = {
    userId: null,
    current: false,
    userName: '',
    uuid: '',
    age: null,
    avatarUrl: null,
    avatarBody: null,
  };
  permissions = {
    create: false,
    duplicate: false,
    edit: false,
    delete: false,
    ai: false
  }

  listActivity: QuestionaryDTO[] = [];
  listQuestionnaire: QuestionaryDTO[] = [];
  listCatalogs: CatalogDTO[] = [];
  currentQuestionnaire: QuestionaryDTO = null;
  listAttempts: AttemptDTO[] = [];
  uxView: '-view-1' | '-view-2' | '-view-3' | '-view-4' | '-view-5' = '-view-1';
  uxContentView = [
    { name: 'activity', view: '-view-1', title: 'Actividad' },
    { name: 'catalog', view: '-view-2', title: 'Catalogo' },
    { name: 'details', view: '-view-3', title: 'Detalles' },
    { name: 'stats', view: '-view-4', title: 'Estadisticas' },
    { name: 'settings', view: '-view-5', title: 'Configuración' },
  ];
  uxContentCurrent = { name: 'activity', view: '-view-1', title: 'Actividad' };
  uxContentIndex = 0;

  actionsAttempts = false;

  translateLabels = {
    attempt_error_generation: '',
  };

  public luIcon = LuIcons;
  uxUtils = new UxUtils();
  utils = new Utils();
  listRevealAnimation = '';
  DEFAULT_LEVELS = 10;

  constructor(private commonServices: CommonServices,
    private uiServices: UiServices,
    private translate: TranslateService,
    public store: AppStateStore) { }

  async ngOnInit() {
  }

  async ngAfterViewInit() {
    await this.setupLanguage();
    // this.viewActivity();
    this.viewCatalog();
  }

  //#region DATA
  async setupLanguage(next?: Function) {
    this.showView('activity');
    let state = await this.store.getAll();
    console.log('dashboard.state: ', state);

    this.settings = state;
    this.profile = state.user;

    if (this.settings) {
      this.permissions = this.settings.permissions as PermissionsDTO;
      this.translate.setDefaultLang(this.settings.language);
      const keys = Object.keys(this.translateLabels);
      this.translate.get(keys).subscribe((res) => {
        this.translateLabels = res;
      });
      if (next) { next(); }
      return true;
    }
    return false;
  }

  async getAttempts(quiz: QuestionaryDTO) {
    const attempts = await this.commonServices.getAttemptByQuestionaryId(quiz.questionaryId);
    this.listAttempts = attempts && attempts.length ? attempts : [];
  }

  async createLevelsQuestionary(quiz: QuestionaryDTO) {
    const attempts = await this.commonServices.createNewAttemptLevels(quiz.questionaryId, this.profile.userId, true);
    console.log('attempts created: ', attempts);
  }

  async createattempt() {
    try {
      const attempt = await this.commonServices.createNewAttempt(this.currentQuestionnaire.questionaryId, this.profile.userId, true);
      ;
      if (!attempt) {
        this.uiServices.notification(this.translateLabels.attempt_error_generation, { type: 'error' })
        return;
      } else if (attempt) {
        this.goToCompleteAttempt(attempt);
      }
    } catch (error) {
      console.log('error: ', error);
      this.uiServices.notification(`Ocurrio un erroro interno `, { type: 'error', closeTimer: 3000 });
    }
  }

  async resetAttempts(quiz: QuestionaryDTO) {
    await Promise.all(
      this.listAttempts.map(async (attemp) => {
        await this.commonServices.deleteAttempt(attemp.attemptId);
      })
    );

    this.returnMain();
  }

  async loadActivity() {
    this.uiServices.showLoader(true);

    const list = await this.commonServices.getAllQuestionary();
    if (list) {
      this.listQuestionnaire = list;
      console.log('this.listQuestionnaire: ', this.listQuestionnaire);
    }
    // if (this.selected) {
    //   const quiz = this.listQuestionnaire.find((quiz) => quiz.questionaryId == this.selected);
    //   if (this.listQuestionnaire.length && quiz) {
    //     this.showDetailsQuiz(quiz);
    //   }
    // }
    this.uiServices.showLoader(false);
  }

  async loadCatalogs() {
    this.uiServices.showLoader(true);

    this.listCatalogs = [];
    const templates = await this.commonServices.getAllTemplates();
    this.listQuestionnaire = await this.commonServices.getAllQuestionary();

    if (templates && templates.length) {
      const validList = this.listQuestionnaire.filter(x => x.file && x.version);

      templates.map(x => {
        const found = validList.filter(y => y.file == x.name);
        const quizLocal = found.length >= 1 ? found[0] : null;
        x.installed = false;
        x._showDetails = false;

        if (quizLocal) {
          x.installed = true;
          x.questionaryId = quizLocal.questionaryId;
          x.questionary = quizLocal;

          const isUpdate = compareVersions(quizLocal.version, x.version);
          x.update = isUpdate != 0;
        }
      });

      this.listCatalogs = this.utils.groupBy(templates, 'type', 'category');
    }

    this.uiServices.showLoader(false);
  }

  async loadStats() {
    this.uiServices.showLoader(true);

    const data = await this.commonServices.getAllStats();
    if (data) {
    }
    // if (this.selected) {
    //   const quiz = this.listQuestionnaire.find((quiz) => quiz.questionaryId == this.selected);
    //   if (this.listQuestionnaire.length && quiz) {
    //     this.showDetailsQuiz(quiz);
    //   }
    // }
    this.uiServices.showLoader(false);
  }

  async getExternalFile(file: TemplateFileDTO, update = false) {
    this.uiServices.showLoader(true);
    const response = await this.commonServices.getFileExternal(file.path)
    response.file = file.name;
    const _response = normalizeQuestionaryDTO((response as QuestionaryDTO));
    let questionary = null;
    if (file.questionaryId && update) {
      questionary = await this.commonServices.updateFileExternalToLocal(file, _response);
      file.installed = true;
      file.update = false;
    } else {
      questionary = await this.commonServices.importFileExternal(file, _response);
    }
    console.log('questionary: ', questionary);
    await this.createLevelsQuestionary(questionary);

    this.uiServices.showLoader(false);
  }
  //#endregion DATA

  //#region EVENTS
  async returnMain() {
    this.listQuestionnaire.map((item) => {
      item._current = false;
    });
    this.currentQuestionnaire = null;

    await this.uxUtils.wait(500);
    this.showView('catalog');
    this.commonServices.navigate('dashboard');
  }

  createQuiz() {
    this.commonServices.navigate('quizcreate');
  }

  selectQuiz() {
    this.commonServices.navigate('quizselection');
  }

  editQuiz(quiz: QuestionaryDTO) {
    this.commonServices.navigate('quizedit', quiz.questionaryId.toString());
  }

  goToCompleteAttempt(attempt: AttemptDTO) {
    this.commonServices.navigate('attemptevalue', attempt.attemptId.toString());
  }

  goToReviewAttempt(attempt: AttemptDTO) {
    this.commonServices.navigate('attemptreview', attempt.attemptId.toString());
  }

  showActions() {
    this.actionsAttempts = !this.actionsAttempts;
  }

  async showDetailsQuiz(quiz: QuestionaryDTO) {
    this.actionsAttempts = false;
    this.listQuestionnaire.map((item) => {
      item._current = quiz.questionaryId == item.questionaryId;
    });
    this.showView('details');
    this.currentQuestionnaire = quiz;
    this.getAttempts(this.currentQuestionnaire);

    document.querySelector('#quiz-list-screen-slider').scrollTo({
      top: 0,
      left: 0,
      behavior: 'smooth'
    });
    this.commonServices.navigate('dashboard', this.currentQuestionnaire.questionaryId.toString());
  }

  async duplicateQuiz(quiz: QuestionaryDTO) {
    const quizData = await this.commonServices.duplicateQuestionary(quiz.questionaryId);
    if (quizData) {
      this.uiServices.notification(`Examen Duplicado correctamente`, { type: 'info', closeTimer: 3000 });
      this.commonServices.navigate('quizedit', `${quizData.questionaryId}`);
    }
  }

  async deleteQuiz(quiz: QuestionaryDTO) {
    const _quiz = await this.commonServices.deleteQuestionary(quiz.questionaryId);
    if (_quiz) {
      this.uiServices.notification(`Examen Eliminado correctamente`, { type: 'success', closeTimer: 3000 });
      this.viewActivity();
      this.returnMain();
    }
  }

  showSearch() {
    console.log('showSearch: ');
  }

  onNewQuiz() {
    this.onAction({ event: 'create', value: 'quiz' });
  }

  gotoSettings() {
    this.commonServices.navigate('settings');
  }

  async showView(name: 'activity' | 'catalog' | 'stats' | 'details' | 'settings', after?: Function) {
    this.listRevealAnimation = '';
    const newIndex = this.uxContentView.findIndex(form => form.name == name);
    this.uxContentCurrent = this.uxContentView[newIndex];
    this.uxView = this.uxContentCurrent.view as '-view-1' | '-view-2' | '-view-3' | '-view-4';
    this.uxContentIndex = newIndex;

    this.listRevealAnimation = 'list-reveal --reveal-bottom';
    await this.uxUtils.wait(1500);
    this.valueChange(this.uxContentCurrent.name);
    // console.log('this.uxContentCurrent: ', this.uxContentCurrent);

    if (after) { after() }
  }

  valueChange(value: string) {
    this.onChange.emit({ action: 'ui_update', value: value });
  }

  onAction(evt: { event: string, value: any }) {
    if (evt.event == 'create' && evt.value == "quiz") {
      this.selectQuiz();
    }
  }

  viewActivity() {
    this.showView('activity');
    this.loadActivity();
  }

  viewCatalog() {
    this.showView('catalog');
    this.loadCatalogs();
  }

  viewStats() {
    this.showView('stats');
    this.loadStats();
  }

  viewSettings() {
    this.showView('settings');
    // this.loadStats();
  }

  detailsCard(template: TemplateFileDTO) {
    console.log('template: ', template);
    this.resetTemplates();
    template._showDetails = true;
    // this.showDetailsQuiz(template.questionary)
  }

  private resetTemplates() {
    this.listCatalogs.map(catalog => {
      catalog.content._showDetails = false;
    });
  }

  actionCard(template: TemplateFileDTO) {

    if (!template.installed && !template.update) {
      this.getExternalFile(template);
    }

    if (template.installed && template.update) {
      this.getExternalFile(template, true);
    }

    if (template.installed && !template.update) {
      this.showDetailsQuiz(template.questionary)
    }

  }

  onChangeUI(event: any) {
    console.log('event: ', event);

  }


  //#endregion EVENTS

  //#region CONVERTERS

  //#endregion CONVERTERS
}
