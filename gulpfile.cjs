'use strict';

// Same plugins as class 11, with two differences:
//  - package.json says "type": "module" (the /api functions need it), so this file is gulpfile.cjs
//  - browser-sync forwards to dev-server.js (a proxy), so the /api routes work at http://localhost:3000

// all plugins
const gulp = require('gulp');
const sass = require('gulp-sass')(require('sass'));
const cssnano = require('gulp-cssnano');
const sourcemaps = require('gulp-sourcemaps');
const autoprefixer = require('gulp-autoprefixer');
const browserSync = require('browser-sync').create();
const { spawn } = require('child_process');

const jshint = require('gulp-jshint');
const webpackStream = require('webpack-stream');

// Expose the sass to css task: src/sass/main.scss -> dist/css/main.css
function sassworkflow() {
    return gulp
        .src('./src/sass/**/*.scss')
        .pipe(sourcemaps.init())
        .pipe(sass().on('error', sass.logError))
        .pipe(cssnano())
        .pipe(autoprefixer({
            overrideBrowserslist: ['last 2 versions'],
            cascade: false
        }))
        .pipe(sourcemaps.write('./'))
        .pipe(gulp.dest('./dist/css/'))
        .pipe(browserSync.stream());
}
exports.sassworkflow = sassworkflow;

function lint() {
    return gulp
        .src('src/js/*.js')
        .pipe(jshint())
        .pipe(jshint.reporter('default'));
}
exports.lint = lint;

// Bundle the ES6 modules with webpack (+ babel): src/js/app.js -> dist/js/scripts.js
function scripts() {
    return gulp
        .src('./src/js/app.js')
        .pipe(webpackStream(require('./webpack.config.cjs')))
        .pipe(gulp.dest('./dist/js'))
        .pipe(browserSync.reload({
             stream: true
         }));
}
exports.scripts = scripts;

// Start dev-server.js on port 3100. It serves the page and runs the /api functions.
// browser-sync (port 3000) sits in front of it, so you still get live reload.
let apiServer;
function startApi(done) {
    apiServer = spawn('node', ['dev-server.js'], {
        env: Object.assign({}, process.env, { PORT: '3100' }),
        stdio: 'inherit'
    });
    process.on('exit', () => apiServer.kill());
    setTimeout(done, 500);
}

function watchtask() {
    browserSync.init({
        proxy: 'localhost:3100',
        port: 3000,
        ui: false
    });

    gulp.watch('./src/sass/**/*.scss', sassworkflow);
    gulp.watch('./src/js/*.js', gulp.parallel(scripts, lint));
    gulp.watch('./index.html').on('change', browserSync.reload);
}
exports.watchtask = watchtask;

// build only (what Vercel runs): $ npm run build
const build = gulp.parallel(sassworkflow, scripts);
exports.build = build;

gulp.task('default', gulp.series(build, startApi, watchtask));
