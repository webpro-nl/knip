import { createTicket } from './index.ts';
import { currentSeason, getSchedule, loadConfig, nextHoliday } from './service.ts';

createTicket();
nextHoliday();
currentSeason();
loadConfig();
getSchedule();
