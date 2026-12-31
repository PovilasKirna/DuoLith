import type { Recordings } from '@/audio/sound';
import site from '@/content/site.json';
import { createCourse } from '@/engine/course';
import type { Item } from '@/types';

/* The few lines that the finished pages show, with their recordings. So these pages work before the API has answered. */

// What a drill trains comes from the API, and nothing here asks for it.
export const siteCourse = createCourse({ levels: [], items: site.lines as unknown as Item[] });
export const siteRecordings: Recordings = new Map(site.recordings.map((each) => [each.text, each]));
