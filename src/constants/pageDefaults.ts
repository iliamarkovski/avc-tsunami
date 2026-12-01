import packageJson from '../../package.json';
import { environment } from '@/config/environment';

export const TEAM_NAME = 'AVC Tsunami';
export const DEFAULT_HALL_ID = environment.defaultHallId;
export const OTHER_VALUE = 'other';
export const SUPER_ADMIN_ID = environment.superAdminId;
export const LOCAL_STORAGE_VIEW = 'selectedView';
export const LOCAL_STORAGE_TAB = 'selectedTab';
export const LATEST_VERSION = packageJson.version;
