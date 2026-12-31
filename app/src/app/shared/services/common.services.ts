import { HttpClient } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { Router } from '@angular/router';
import { AnswerDTO, AttemptDTO, CatalogDTO, getNewAttemptDTO, getPermissionsDTO, getSettingsDTO, LogDTO, normalizeAttemptDTO, normalizeQuestionaryDTO, queryAttemptDTO, queryQuestionaryDTO, QuestionaryDTO, QuestionDTO, SettingsDTO, TemplateFileDTO, ThemeDTO, ThemePropertiesDTO, UserDTO } from '../data/entities/dtos';
import { AttemptState, QuizType } from '../data/enumerables/enumerables';
import { TransformData } from '../data/utils/transformData';
import { DatabaseService } from './database/sql.database.service';
import { Utils } from '../data/utils/utils';

@Injectable()
export class CommonServices {

  availableLangs = [{ name: 'English', value: 'en' }, { name: 'Español', value: 'es' }];
  currentLang = '';

  private readonly resourcesUrl =
    'https://sergal-developer.github.io/simexam/assets/';

  // private readonly resourcesUrl =
  //   'http://localhost:4401/assets/';



  transform = new TransformData();
  utils = new Utils();
  DEFAULT_SPLIT_NUM = 10;

  constructor(
    private _http: HttpClient,
    private _router: Router,
    private _services: DatabaseService) { }

  //#region PUBLIC METHODS

  //#region SETTINGS
  async getAllSettings(): Promise<SettingsDTO[]> {
    return await this._services.getAllSettings();
  }

  async getCurrentSettings(): Promise<SettingsDTO> {
    const data = await this.getAllSettings();
    if (data && data.length) {
      return await this.getSettingCompleteById(data[0].settingId);
    }
    return null;
  }

  async getSettingCompleteById(settingId: number = 0): Promise<SettingsDTO> {
    return await this._services.getSettingCompleteById(this.verifyNumber(settingId));
  }

  async saveSettings(data: SettingsDTO): Promise<SettingsDTO> {
    return await this._services.postSetting(data);
  }

  async deleteSettingById(id: number): Promise<any> {
    return await this._services.deleteSetting(this.verifyNumber(id));
  }
  //#endregion SETTINGS

  //#region THEMES
  async getThemes(): Promise<ThemeDTO[]> {
    return await this._services.getAllThemes();
  }

  async saveTheme(data: ThemeDTO): Promise<ThemeDTO> {
    return await this._services.postTheme(data);
  }
  //#endregion THEMES

  //#region USERS
  async getAllUsers() {
    return await this._services.getAllUsers();
  }

  async getUserById(userId: number) {
    return await this._services.getUserById(this.verifyNumber(this.verifyNumber(userId)));
  }

  async getCurrentUser(): Promise<UserDTO> {
    return await this._services.getCurrentUser();
  }

  async saveUser(user: UserDTO) {
    return await this._services.saveUser(user);
  }

  async deleteUser(userId: number) {
    let response = await this._services.deleteUser(this.verifyNumber(this.verifyNumber(userId)));
    return response && response.length ? response[0] : null;
  }
  //#endregion USERS

  //#region QUESTIONNAIRES
  async getAllQuestionary(): Promise<QuestionaryDTO[]> {
    let response: QuestionaryDTO[] = await this._services.getAllQuestionary();
    response = response && response.length ?
      response.map(data => {
        return normalizeQuestionaryDTO(data);
      }) : []
    return response;
  }

  async getQuestionaryById(id: number): Promise<QuestionaryDTO> {
    const response = await this._services.getQuestionaryById(this.verifyNumber(id));
    return response ? normalizeQuestionaryDTO(response) : null;
  }

  async saveQuestionary(data: QuestionaryDTO): Promise<QuestionaryDTO> {
    // preparar los datos en modo cadena
    data = queryQuestionaryDTO(data);

    // Guardar el quiz primero
    const response: QuestionaryDTO = await this._services.saveQuestionary(data);
    return response ? normalizeQuestionaryDTO(response) : null;
  }

  async duplicateQuestionary(id: number): Promise<QuestionaryDTO> {
    const _questionnaire = await this._services.getQuestionaryById(this.verifyNumber(id));
    // clean _quiz to save as new record
    _questionnaire.questionaryId = null;
    _questionnaire.title = `${_questionnaire.title}`;
    _questionnaire.updatedDate = new Date().getTime();
    _questionnaire.questionsCount = _questionnaire.questions.length;

    return await this.saveQuestionary(_questionnaire);
  }

  async deleteQuestionary(id: number): Promise<QuestionaryDTO> {
    let response = await this._services.deleteQuestionary(this.verifyNumber(id));
    return response ? normalizeQuestionaryDTO(response) : null;
  }
  //#endregion QUESTIONNAIRES

  //#region ATTEMPTS
  async getAllAttempts(): Promise<AttemptDTO[]> {
    let response: AttemptDTO[] = await this._services.getAllAttempts()
    response = response && response.length ?
      response.map(data => {
        return normalizeAttemptDTO(data);
      }) : []
    return response;
  }

  async getAttemptByQuestionaryId(id: number): Promise<AttemptDTO[]> {
    let response = await this._services.getAttemptByQuestionaryId(this.verifyNumber(id));
    console.log('response: ', response);
    return response ? response.map(data => {
      return normalizeAttemptDTO(data);
    }) : [];
  }

  async getAttemptById(id: number): Promise<AttemptDTO> {
    let response = await this._services.getAttemptById(this.verifyNumber(id));
    return response ? normalizeAttemptDTO(response) : null;
  }

  async createNewAttempt(questionaryId: number, userId: number, shuffle: boolean = true,): Promise<AttemptDTO> {
    const questionarie = await this.getQuestionaryById(questionaryId);
    if (!questionarie) {
      return null;
    }

    // create new atempt
    const rawAttempt = getNewAttemptDTO(questionarie, userId);

    // SHUFFLE questions and answers
    const suffleTypes = [QuizType.trivia, QuizType['true-false'], QuizType.simple, QuizType.popularity];
    if (suffleTypes.includes(questionarie.type)) {
      if (shuffle) {
        let _questions = (rawAttempt.questions as QuestionDTO[]);
        _questions = _questions.map(question => {
          question.answers = question.answers && question.answers.length ? this.transform.shuffleArray((question.answers as AnswerDTO[])) : [];
          question.answers = question.answers.filter(ans => ans.answer != '');
          return question;
        })
        rawAttempt.questions = this.transform.shuffleArray((_questions));
        rawAttempt.questions = rawAttempt.questions.filter(question => question.question != '');
      }
    }

    // SAVE DATA
    return await this.saveAttempt(rawAttempt);
  }

  async createNewAttemptLevels(questionaryId: number, userId: number, shuffle: boolean = true,): Promise<{ level: number, attempt: AttemptDTO, error?: any }[]> {
    const questionarie = await this.getQuestionaryById(questionaryId);
    if (!questionarie) {
      return null;
    }

    const results: { level: number, attempt: AttemptDTO, error: any }[] = [];
    // create new atempt in for
    const questionsSplitted = this.splitQuestions((questionarie.questions as QuestionDTO[]));
    console.log('questionsSplitted: ', questionsSplitted);
    if (questionsSplitted.length) {
      for (let counter = 0; counter <= questionsSplitted.length - 1; counter++) {
        try {
          const newAttempt = { ...questionarie };
          newAttempt.questions = questionsSplitted[counter].data;
          newAttempt.questionsCount = newAttempt.questions.length;

          const rawAttempt = getNewAttemptDTO(newAttempt, userId);

          // SHUFFLE questions and answers
          const suffleTypes = [QuizType.trivia, QuizType['true-false'], QuizType.simple, QuizType.popularity];
          if (suffleTypes.includes(questionarie.type)) {
            if (shuffle) {
              let _questions = (rawAttempt.questions as QuestionDTO[]);
              _questions = _questions.map(question => {
                question.answers = question.answers && question.answers.length ? this.transform.shuffleArray((question.answers as AnswerDTO[])) : [];
                question.answers = question.answers.filter(ans => ans.answer != '');
                return question;
              })
              rawAttempt.questions = this.transform.shuffleArray((_questions));
              rawAttempt.questions = rawAttempt.questions.filter(question => question.question != '');
            }
          }

          // SAVE DATA
          const savedAttempt = await this.saveAttempt(rawAttempt);

          results.push({
            level: counter,
            attempt: savedAttempt,
            error: null
          });

        } catch (error) {
          results.push({
            level: counter,
            attempt: null,
            error: error
          });
        }
      }
    }

    return results;
  }

  private splitQuestions(questions: QuestionDTO[]): { level: number, data: QuestionDTO[] }[] {
    const levels = questions.length != 0 ? Math.ceil(questions.length / this.DEFAULT_SPLIT_NUM) : 0;
    let result = [];
    if (levels) {
      for (let i = 0; i < levels; i++) {
        result.push({
          level: result.length + 1,
          data: questions.slice(i, i + this.DEFAULT_SPLIT_NUM)
        });
      }
    } else {
      result = [{
        level: 1,
        data: questions
      }];
    }
    return result;
  }

  async saveAttempt(data: AttemptDTO): Promise<AttemptDTO> {
    const _data = queryAttemptDTO(data);
    // Guardar el quiz primero
    const response: AttemptDTO = await this._services.saveAttempt(_data);
    return response ? normalizeAttemptDTO(response) : null;
  }

  async deleteAttempt(id: number): Promise<AttemptDTO> {
    let response = await this._services.deleteAttempt(this.verifyNumber(id));
    return response ? normalizeAttemptDTO(response) : null;
  }

  async evalueAttemptById(attemptId: number): Promise<AttemptDTO> {
    let attempt = await this.getAttemptById(this.verifyNumber(attemptId));
    attempt.state = AttemptState.completed;
    attempt = normalizeAttemptDTO(attempt);
    // debugger;
    attempt = await this.saveAttempt(attempt);
    return normalizeAttemptDTO(attempt);
  }
  //#endregion ATTEMPTS

  //#region CATALOGS
  async getAllTemplates(): Promise<TemplateFileDTO[]> {
    let response: TemplateFileDTO[] = [];
    const data = await this.getManifetFiles();
    let listFilesAvailable = data && data.files ? data.files : [];
    response = listFilesAvailable.filter(x => x.isEmpty == false);
    return response;
  }

  async getAllCatalogs(): Promise<CatalogDTO[]> {
    let response: CatalogDTO[] = [];
    const data = await this.getManifetFiles();
    let listFilesAvailable = data && data.files ? data.files : [];
    listFilesAvailable = listFilesAvailable.map(x => {
      x._name = x.name.replace('.json', '').replaceAll('-', ' ');
      return x;
    });
    listFilesAvailable = listFilesAvailable.filter(x => x.isEmpty == false);
    const listFilesFiltered = JSON.parse(JSON.stringify(listFilesAvailable));
    response = this.utils.groupBy(listFilesFiltered, 'type', 'category')
    console.log('response: ', response);
    return response;
  }

  async getAllStats(): Promise<CatalogDTO[]> {
    let response: CatalogDTO[] = [];
    const data = await this.getManifetFiles();
    let listFilesAvailable = data && data.files ? data.files : [];
    listFilesAvailable = listFilesAvailable.map(x => {
      x._name = x.name.replace('.json', '').replaceAll('-', ' ');
      return x;
    });
    listFilesAvailable = listFilesAvailable.filter(x => x.isEmpty == false);
    const listFilesFiltered = JSON.parse(JSON.stringify(listFilesAvailable));
    console.log('listFilesFiltered: ', listFilesFiltered);
    return response;
  }
  /*
  //#region QUIZ
  async getAllQuizs(): Promise<QuizDTO[]> {
    let response: QuizDTO[] = await this._services.getAllQuizzes();
    return response;
  }

  async getQuizCompleteById(quizId: number): Promise<QuizDTO> {
    let quiz = await this._services.getQuizCompleteById(this.verifyNumber(quizId));
    return quiz ? normalizeQuizDTO(quiz) : null;
  }

  async saveAllQuiz(quiz: QuizDTO): Promise<QuizDTO> {
    // quiz = quiz || this.mockquiz();
    let data = getQuizDTOValid(quiz);

    // Guardar el quiz primero
    const responseQuiz: QuizDTO = await this._services.saveQuiz(data.quiz);
    quiz.quizId = responseQuiz.quizId;

    // Preparar nuevamente los datos con el quizId
    data = getQuizDTOValid(quiz);

    await Promise.all(
      quiz.answers.map(async (answer: QuizAnswerDTO) => {
        const responseAnswer = await this._services.saveAnswer(answer);
        answer.answerId = responseAnswer.answerId;

        // Guardar todas las opciones y esperar a que terminen
        await Promise.all(answer.options.map(async (option: QuizAnswerOptionDTO) => {
          option.answerId = answer.answerId;
          const responseOption = await this._services.saveQuizAnswerOption(option);
          option.optionId = responseOption.optionId;
        }))
      })
    );

    return normalizeQuizDTO(quiz);
  }

  async duplicateQuiz(quizId: number): Promise<QuizDTO> {
    const _quiz = await this._services.getQuizCompleteById(this.verifyNumber(quizId));

    // clean _quiz to save as new record
    _quiz.quizId = null;
    _quiz.title = `${_quiz.title}`;
    _quiz.updatedDate = new Date().getTime();
    _quiz.answers.forEach(answer => {
      answer.answerId = null;
      answer.updatedDate = new Date().getTime();
      answer.options.forEach(option => {
        option.optionId = null;
        option.updatedDate = new Date().getTime();
      })
    });

    return await this.saveAllQuiz(_quiz);
  }

  async deleteQuiz(quizId: number): Promise<QuizDTO> {
    let response = await this._services.deleteQuiz(this.verifyNumber(quizId));
    return response && response.length ? response[0] : null;
  }

  prepareQueryAnswersOptions(quiz: QuizDTO): { quiz: QuizDTO, answers: QuizAnswerDTO[], answerOptions: QuizAnswerOptionDTO[] } {
    const _quiz: QuizDTO = {
      quizId: quiz.quizId == -1 ? null : quiz.quizId,
      uuid: quiz.uuid || uuidv4(),
      title: quiz.title,
      time: quiz.time || 0,
      creationDate: quiz.creationDate,
      updatedDate: quiz.updatedDate,
      startDate: quiz.startDate || 0,
    };

    const answers = [];
    const answerOptions = [];

    quiz.answers.map(answer => {
      answer.answerId = answer.answerId == -1 ? null : answer.answerId;
      answer.quizId = quiz.quizId;
      if (answer.title != '') {
        answers.push(answer);
      }

      answer.options.map(option => {
        option.answerId = answer.answerId;
        option.optionId = option.optionId == -1 ? null : option.optionId;
        option.isCorrect = option._selected == true;

        if (answer.title != '' && option.content != '') {
          answerOptions.push(option);
        }
      });
    })

    return { quiz: _quiz, answers: answers, answerOptions: answerOptions };
  }
  //#endregion QUIZ

  //#region QUIZ_ANSWERS
  async getAllAnswers(): Promise<QuizAnswerDTO[]> {
    let response: QuizAnswerDTO[] = await this._services.getAllAnswers();
    return response;
  }

  async getAnswersByQuiz(quizId: number): Promise<QuizAnswerDTO[]> {
    return await this._services.getAnswersByQuiz(this.verifyNumber(quizId));
  }

  async saveAnswer(data: QuizAnswerDTO): Promise<QuizAnswerDTO> {
    return await this._services.saveAnswer(data);
  }

  async deleteAnswer(id: number): Promise<QuizAnswerDTO> {
    let response = await this._services.deleteAnswer(this.verifyNumber(id));
    return response && response.length ? response[0] : null;
  }
  //#endregion QUIZ_ANSWERS

  //#region QUIZ_ANSWER_OPTIONS
  async getQuizAnswersOptionsByAnswerId(answerId: number): Promise<QuizAnswerOptionDTO[]> {
    return await this._services.getQuizAnswersOptionsByAnswerId(this.verifyNumber(answerId));
  }

  async saveQuizAnswerOption(data: QuizAnswerOptionDTO): Promise<QuizAnswerOptionDTO> {
    return await this._services.saveQuizAnswerOption(data);
  }

  async deleteQuizAnswerOption(id: number): Promise<QuizAnswerOptionDTO> {
    let response = await this._services.deleteQuizAnswerOption(this.verifyNumber(id));
    return response && response.length ? response[0] : null;
  }
  //#endregion QUIZ_ANSWER_OPTIONS

  //#region ATTEMPTS
  async getAllAttempts(): Promise<AttemptDTO[]> {
    return await this._services.getAllAttempts();
  }

  async getAttemptByQuizId(quizId: number): Promise<AttemptDTO[]> {
    const attempts = await this._services.getAttemptByQuizId(this.verifyNumber(quizId));
    attempts.map(att => {
      return normalizeAttemptDTO(att);
    });
    return attempts;
  }

  async getAttemptCompleteByAttemptId(attemptId: number): Promise<AttemptDTO> {
    const attempt = await this._services.getAttemptCompleteByAttemptId(this.verifyNumber(attemptId));
    return normalizeAttemptDTO(attempt);
  }

  async createAttempt(quizId: number): Promise<AttemptDTO> {
    const quiz = await this.getQuizCompleteById(this.verifyNumber(quizId));
    const _attempt = getAttemptDTO(this.verifyNumber(quizId), 1, quiz.title, quiz.answers);
    const attempt = await this.saveAllAttempt(_attempt);
    return normalizeAttemptDTO(attempt);
  }

  async saveAllAttempt(attempt: AttemptDTO): Promise<AttemptDTO> {
    let data = getAttemptDTOValid(attempt);
    attempt = data.attempt;

    // Guardar el attempt primero
    const responseQuiz: AttemptDTO = await this._services.saveAttempt(attempt);
    attempt.attemptId = responseQuiz.attemptId;

    // Preparar nuevamente los datos con el attemptId
    data = getAttemptDTOValid(attempt);
    attempt = data.attempt;

    await Promise.all(
      attempt.answers.map(async (answer: AttemptAnswerDTO) => {
        const responseAnswer = await this._services.saveAttemptAnswers(answer);
        answer.answerAttemptId = responseAnswer.answerAttemptId;
      })
    );

    attempt.answers = data.answers;
    data = getAttemptDTOValid(attempt);
    attempt = data.attempt;
    return normalizeAttemptDTO(attempt)
  }

  async evalueAttemptById(attemptId: number): Promise<AttemptDTO> {
    let attempt = await this.getAttemptCompleteByAttemptId(this.verifyNumber(attemptId));

    attempt.answers.map(ans => {
      const optCorrect = ans.options.find(opt => opt.isCorrect);
      ans.isCorrect = optCorrect ? ans.selectedOptionId == optCorrect.optionId : false;
      return ans;
    });

    const total = attempt.answers.length;
    const correctAnswers = attempt.answers.filter(ans => ans.isCorrect);

    attempt.score = (correctAnswers.length * 100) / total;
    attempt.state = AttemptState.completed;
    attempt.grade = getGrade(attempt);
    attempt = await this.saveAllAttempt(attempt);
    return normalizeAttemptDTO(attempt);
  }

  async deleteQuizAttempt(attemptId: number): Promise<AttemptDTO> {
    return await this._services.deleteQuizAttempt(this.verifyNumber(attemptId));
  }
  //#endregion ATTEMPTS

  //#region ANSWERS_ATTEMPTS
  async getAttemptAnswersByAttemptId(attemptId: number): Promise<AttemptAnswerDTO[]> {
    return await this._services.getAttemptAnswersByAttemptId(this.verifyNumber(attemptId));
  }

  async saveAttemptAnswers(data: AttemptAnswerDTO): Promise<AttemptAnswerDTO> {
    return await this._services.saveAttemptAnswers(data);
  }
  //#endregion ANSWERS_ATTEMPTS
  */

  //#region LOGS
  async getAllLogs(): Promise<LogDTO[]> {
    return await this._services.getAllLogs();
  }

  async getLogById(id: number): Promise<LogDTO> {
    const response = await this._services.getLogById(this.verifyNumber(id));
    return response && response.length ? response[0] : null;
  }

  async postLog(data: LogDTO): Promise<LogDTO> {
    return await this._services.postLog(data);
  }

  async deleteLog(id: number): Promise<LogDTO[]> {
    return await this._services.deleteLog(this.verifyNumber(id));
  }
  //#endregion LOGS

  //#region NAVIGATION
  navigate(section: string, action?: string, id?: string, props?: any) {
    let params = [];
    props = props || {};
    props.action = action;
    props.id = id || null;

    if (props) {
      const keys = Object.keys(props);
      keys.map((key) => {
        if (props[key]) {
          params.push(`${key}=${props[key]}`);
        }
      })
    }

    console.log('props: ', props);
    if (!props.action) {
      this._router.navigateByUrl(`/${section}`);
    } else {
      let paramsUrl = '';
      params.map((param, index) => {
        paramsUrl = index == 0 ? `?${param}` : `${paramsUrl}&${param}`;
      });
      this._router.navigateByUrl(`/${section}${paramsUrl}`);
    }
  }
  //#endregion NAVIGATION

  //#endregion PUBLIC METHODS

  //#region DEFAULT_DATA

  verifyNumber(id: any): number {
    let num: number = null;
    if (id != null) {
      if (typeof id === 'string') {
        num = parseInt(id);
        console.warn(`El id {${id}} es de tipo cadena.`)
      } else {
        num = id;
      }
    }
    return num;
  }

  defaultThemeLight: ThemePropertiesDTO = {
    appBackground: '#bebebe',
    appBackgroundTransparent: '#bebebe50',
    appColor: '#2d2d2d',
    appFontSize: '16px',
    textFontSize: '16px',
    primary: '#174FA1',
    primaryBackground: '#174FA1',
    primaryBackgroundHover: '#346ec5',
    primaryColor: '#ffffff',
    secondary: '#B30ECF',
    secondaryBackground: '#d47ce3',
    secondaryBackgroundHover: '#be29d8',
    secondaryBackgroundAlterHover: '#bdbdbd',
    secondaryColor: '#000000',
    accent: '#826713',
    accentBackground: '#B30ECF',
    accentBackgroundHover: '#be29d8',
    accentColor: '#444444',
    scrollColor: '#919191',
    scrollBackground: '#940d82',
    formErrorColor: '#a70019',
    formBackground: 'rgba(222, 222, 222, 0.7)',
    formBackgroundSolid: '#494949',
    formBackgroundTransparent: '#49494973',
    notificationColor: '#d0d0d0',
    notificationColorContrast: '#000000',
    notificationSuccess: '#8e9f0f',
    notificationWarning: '#edc464',
    notificationError: '#c12323',
    notificationInfo: '#a6cce3',
    gradeBackgroundPassed: '#E1ECE4',
    gradeColorPassed: '#074b07',
    gradeBackgroundFailed: '#FFE5E7',
    gradeColorFailed: '#620e15',
    gradeBackgroundBarely: '#F6EDC8',
    gradeColorBarely: '#453a0b',
    gradePanelPassed: 'rgba(69, 83, 65, 0.5)',
    gradePanelFailed: 'rgba(204, 166, 166, 0.5)',
    gradePanelBarely: 'rgba(89, 89, 20, 0.5)',
    pillBackground: '#d4d4d4',
    pillColor: '#9b9b9b',
    rootHeroBackground: '#2b2b2b',
    timerBarBackground: '#81b181',
    timerBarContainerBackground: 'rgb(200, 200, 200)',
    statusBackground: '#9c9898',
    answerBorderColor: '#919191',
    answerSelectedColor: '#3a3a3a',
    answerSelectedBackground: '#a9c8e7',
    answerCorrectColor: '#ffffff',
    answerCorrectColorText: '#06700b',
    answerCorrectBorderColor: '#b8ded4',
    answerCorrectBackground: '#3e8246',
    answerIncorrectColor: '#e5acac',
    answerIncorrectBackground: '#630f2b',
    answerIncorrectBorderColor: '#c34c74',
    grayBackdropBackground: 'rgba(225, 225, 225, 0.4)',
    borderColorTransparent: 'rgba(0, 0, 0, 0.5)',
    matLabelBackground: 'rgba(238, 238, 238, 0.7)',
    matLabelContrastBackground: 'rgba(76, 76, 76, 0.7)',
    itemOptionBorder: 'rgba(64, 64, 64, 0.5)',
    stadisticBackground: 'rgba(193, 191, 191, 0.5)'
  };

  defaultThemeDark: ThemePropertiesDTO = {
    appBackground: '#000000',
    appBackgroundTransparent: '#00000050',
    appColor: '#d0d0d0',
    appFontSize: '16px',
    textFontSize: '16px',
    primary: '#174FA1',
    primaryBackground: '#174FA1',
    primaryBackgroundHover: '#346ec5',
    primaryColor: '#FFFCFF',
    secondary: '#B30ECF',
    secondaryBackground: '#B30ECF',
    secondaryBackgroundHover: '#be29d8',
    secondaryBackgroundAlterHover: '#251725',
    secondaryColor: '#e4e4e4',
    accent: '#FFD477',
    accentBackground: '#FFD477',
    accentBackgroundHover: '#d1aa56',
    accentColor: '#444444',
    scrollColor: '#919191',
    scrollBackground: '#940d82',
    formErrorColor: '#f08d9c',
    formBackground: 'rgba(33, 33, 33, 0.7)',
    formBackgroundSolid: '#494949',
    formBackgroundTransparent: '#49494973',
    notificationColor: '#d0d0d0',
    notificationColorContrast: '#000000',
    notificationSuccess: '#8e9f0f',
    notificationWarning: '#edc464',
    notificationError: '#c12323',
    notificationInfo: '#a6cce3',
    gradeBackgroundPassed: '#E1ECE4',
    gradeColorPassed: '#074b07',
    gradeBackgroundFailed: '#FFE5E7',
    gradeColorFailed: '#620e15',
    gradeBackgroundBarely: '#F6EDC8',
    gradeColorBarely: '#453a0b',
    gradePanelPassed: 'rgba(69, 83, 65, 0.5)',
    gradePanelFailed: 'rgba(43, 11, 17, 0.5)',
    gradePanelBarely: 'rgba(89, 89, 20, 0.5)',
    pillBackground: '#3d3d3d',
    pillColor: '#585858',
    rootHeroBackground: '#2b2b2b',
    timerBarBackground: '#0c770c',
    timerBarContainerBackground: 'rgb(200, 200, 200)',
    statusBackground: '#323232',
    answerBorderColor: '#919191',
    answerSelectedColor: '#ebebeb',
    answerSelectedBackground: '#4287cf',
    answerCorrectColor: '#ffffff',
    answerCorrectColorText: '#06700b',
    answerCorrectBorderColor: '#b8ded4',
    answerCorrectBackground: '#2E5248',
    answerIncorrectColor: '#e5acac',
    answerIncorrectBackground: '#630f2b',
    answerIncorrectBorderColor: '#c34c74',
    grayBackdropBackground: 'rgba(50, 50, 50, 0.7)',
    borderColorTransparent: 'rgba(0, 0, 0, 0.5)',
    matLabelBackground: 'rgba(61, 61, 61, 0.7)',
    matLabelContrastBackground: 'rgba(76, 76, 76, 0.7)',
    itemOptionBorder: 'rgba(64, 64, 64, 0.5)',
    stadisticBackground: 'rgba(0, 0, 0, 0.5)'
  };

  async getStructure() {
    return await this._services.getStructure();
  }

  async saveDefaultData(): Promise<SettingsDTO> {
    let settings = await this._services.getSettingCompleteById(0);

    if (!settings) {
      await this._services.postLanguage({ name: 'Español', value: 'es' });
      await this._services.postLanguage({ name: 'English', value: 'en' });
      // verify if data is saved 
      const languages = await this._services.getAllLanguages();
      console.log('languages: ', languages);
      await this._services.postTheme({ id: 'light', content: this.getRootVariableStyles() });
      const themes = await this._services.getAllThemes();
      console.log('themes: ', themes);

      const permissions = {
        create: true,
        delete: false,
        duplicate: true,
        edit: true,
        ai: false
      };

      await this._services.postSetting({ settingId: 0, language: 'en', theme: 'light', permissions: permissions });
      settings = await this._services.getSettingCompleteById(0);
    }

    const languages = await this._services.getAllLanguages();
    console.log('languages: ', languages);
    const themes = await this._services.getAllThemes();
    console.log('themes: ', themes);
    return settings;
  }

  async setupDefaultData(existDatabaseStructure = false) {
    if (existDatabaseStructure) {
      const setting = await this.getCurrentSettings();
      if (setting) {
        const languages = [];
        setting._languages.map((lan) => {
          languages.push(lan.value);
        });
        return setting;
      }
    }

    return this.setDefaultSettings();
  }

  private setDefaultSettings(): SettingsDTO {
    const languages = []
    this.availableLangs.map((lan) => {
      languages.push(lan);
    });

    const setting = getSettingsDTO(this.availableLangs[0].value, 'dark', getPermissionsDTO(true, true, true, false, false));

    setting._languages = languages;
    setting._themes = [
      { id: 'light', content: this.getRootVariableStyles() },
    ];
    setting._colors = [];

    return setting;
  }
  //#endregion DEFAULT_DATA


  //#region EXTERNAL DATA
  async getManifetFiles(): Promise<any> {
    const url = `${this.resourcesUrl}asset-manifest.json`;
    return this._http.get(url).toPromise();
  }

  async getFileExternal(path): Promise<any> {
    const url = `${this.resourcesUrl}${path}`;
    return this._http.get(url).toPromise();
  }

  async importFileExternal(file: TemplateFileDTO, template: QuestionaryDTO): Promise<QuestionaryDTO> {
    if (file) {
      template.type = QuizType[file.type];
      const _template = normalizeQuestionaryDTO((template as QuestionaryDTO));
      return await this.saveQuestionary(_template);
    }
    return null;
  }

  async updateFileExternalToLocal(file: TemplateFileDTO, template: QuestionaryDTO): Promise<QuestionaryDTO> {
    if (file) {
      let oldQuestionary = await this.getQuestionaryById(file.questionaryId);
      template.type = QuizType[file.type];
      const _template = normalizeQuestionaryDTO((template as QuestionaryDTO));
      oldQuestionary = { ...oldQuestionary, ..._template };
      return await this.saveQuestionary(oldQuestionary);
    }
    return null;
  }
  //#endregion EXTERNAL DATA

  //#region UX
  getRootVariableStyles(): { [name: string]: string } {
    const rootStyles = getComputedStyle(document.querySelector(':root'));
    const styleVarNames = Array.from(rootStyles).filter(style => style.includes('--'));
    const variableObject = {};
    styleVarNames.map(name => {
      const formatName = name.replace('--', '');
      variableObject[formatName] = this.getRootVariableStyle(name);
    });
    return variableObject;
  }

  setRootVariableStyle(name: string, value: string) {
    document.documentElement.style.setProperty(name, value);
  }

  getRootVariableStyle(name: string) {
    const rootStyles = getComputedStyle(document.querySelector(':root'));
    return rootStyles.getPropertyValue(name).trim();
  }

  getDeviceProperties() {
    const _screenWidth = window.innerWidth;
    const _screenHeight = window.innerHeight;
    const orientation = window.matchMedia("(orientation: portrait)").matches;

    const baseSizeText = _screenWidth * 0.02;
    let responsiveSizeText = baseSizeText;

    if (_screenWidth > 1200) {
      responsiveSizeText = 24;
    }

    if (responsiveSizeText < 14) {
      responsiveSizeText = 14;
    }

    const deviceProps = {
      screenWidth: _screenWidth,
      screenHeight: _screenHeight,
      baseSizeText: baseSizeText,
      responsiveSizeText: responsiveSizeText,
      orientation: orientation ? 'portrait' : 'landscape',
    }

    // update values of global styles
    this.setRootVariableStyle('--screenWidth', `${deviceProps.screenWidth}`);
    this.setRootVariableStyle('--screenHeight', `${deviceProps.screenHeight}`);
    this.setRootVariableStyle('--baseSizeText', `${deviceProps.baseSizeText}`);
    this.setRootVariableStyle('--responsiveSizeText', `${deviceProps.responsiveSizeText}`);
    this.setRootVariableStyle('--orientation', `${deviceProps.orientation}`);
    this.setRootVariableStyle('--screenWidth', `${deviceProps.screenWidth}`);
    return deviceProps;
  }
  //#endregion UX
}
