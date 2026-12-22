#include <gtk/gtk.h>
#include <webkit2/webkit2.h>
#include <stdio.h>
#include <string.h>

static int exit_code;
static gboolean exercise;
/* Only the throwaway native demo accepts this fixed interaction check. */
static const char *workflow =
    "(()=>{if(!document.body.innerText.includes('Temporary demo'))return false;"
    "let stage=window.rehearsal||0;"
    "const button=label=>Array.from(document.querySelectorAll('button:enabled')).find(b=>b.innerText.includes(label));"
    "const next=label=>{const b=button(label); if(b){window.rehearsal=stage+1;b.click()}return false};"
    "if(stage===0)return next('Create project');"
    "if(stage===1&&document.querySelector('.react-flow__node'))return next('Save revision');"
    "if(stage===2)return next('Run checks');"
    "if(stage===3&&document.querySelector('[data-rule=max_voltage][data-status=FAIL]'))return next('Locate meter / in');"
    "if(stage===4&&document.activeElement.getAttribute('aria-label')==='meter / in')return next('Experiments');"
    "if(stage===5)return next('Measure path');"
    "if(stage===6&&document.querySelectorAll('.plots svg').length===2)return next('History');"
    "return stage===7&&!!document.querySelector('select[aria-label=\"Revision history\"] option')})()";
static gboolean timeout(gpointer data) {
    g_printerr("Workshop readiness timed out\n");
    gtk_main_quit();
    return G_SOURCE_REMOVE;
}
static void inspected(GObject *view, GAsyncResult *res, gpointer data) {
    JSCValue *value = webkit_web_view_evaluate_javascript_finish(WEBKIT_WEB_VIEW(view),res,NULL);
    if (value && jsc_value_to_boolean(value)) {
        g_print("%s\n",exercise ? "Native demo created, saved, checked, located a port, measured a trial and opened history" : "Native window and authenticated API ready");
        exit_code = 0;
        gtk_main_quit();
    }
    if (value) g_object_unref(value);
}
static gboolean inspect(gpointer data) {
    webkit_web_view_evaluate_javascript(WEBKIT_WEB_VIEW(data),
        exercise ? workflow : "(document.body.innerText.includes('Temporary demo') || document.body.innerText.includes('Local MongoDB')) && !!document.querySelector('button')",
        -1,NULL,NULL,NULL,inspected,NULL);
    return G_SOURCE_CONTINUE;
}
static gboolean destination(WebKitDownload *download,const gchar *filename,gpointer window) {
    GtkWidget *dialog = gtk_file_chooser_dialog_new("Save BuildCheck JSON",GTK_WINDOW(window),
        GTK_FILE_CHOOSER_ACTION_SAVE,"Cancel",GTK_RESPONSE_CANCEL,"Save",GTK_RESPONSE_ACCEPT,NULL);
    gtk_file_chooser_set_current_name(GTK_FILE_CHOOSER(dialog),filename);
    gtk_file_chooser_set_do_overwrite_confirmation(GTK_FILE_CHOOSER(dialog),TRUE);
    if (gtk_dialog_run(GTK_DIALOG(dialog)) == GTK_RESPONSE_ACCEPT) {
        gchar *uri=gtk_file_chooser_get_uri(GTK_FILE_CHOOSER(dialog));
        webkit_download_set_destination(download,uri);
        g_free(uri);
    } else webkit_download_cancel(download);
    gtk_widget_destroy(dialog);
    return TRUE;
}
static void downloading(WebKitWebContext *context,WebKitDownload *download,gpointer window) {
    g_signal_connect(download,"decide-destination",G_CALLBACK(destination),window);
}
int main(int argc,char **argv) {
    char url[256];
    if (!fgets(url,sizeof url,stdin) || !g_str_has_prefix(url,"http://127.0.0.1:")) return 2;
    url[strcspn(url,"\n")]=0;
    gboolean smoke=argc==2 && !strcmp(argv[1],"--smoke");
    if (!gtk_init_check(NULL,NULL)) return 3;
    GtkWidget *window=gtk_window_new(GTK_WINDOW_TOPLEVEL);
    gtk_window_set_title(GTK_WINDOW(window),"BuildCheck");
    gtk_window_set_default_size(GTK_WINDOW(window),1280,820);
    g_signal_connect(window,"destroy",G_CALLBACK(gtk_main_quit),NULL);
    WebKitWebContext *context=webkit_web_context_new_ephemeral();
    g_signal_connect(context,"download-started",G_CALLBACK(downloading),window);
    GtkWidget *view=webkit_web_view_new_with_context(context);
    gtk_container_add(GTK_CONTAINER(window),view);
    gtk_widget_show_all(window);
    webkit_web_view_load_uri(WEBKIT_WEB_VIEW(view),url);
    exercise=argc==2 && !strcmp(argv[1],"--exercise");
    if (smoke || exercise) {
        exit_code=1;
        g_timeout_add(500,inspect,view);
        g_timeout_add_seconds(exercise ? 40 : 15,timeout,NULL);
    }
    gtk_main();
    g_object_unref(context);
    return exit_code;
}
