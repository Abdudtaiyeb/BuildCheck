/* Project-local Linux desktop shortcut. The adjacent package owns storage and startup. */
#include <limits.h>
#include <stdio.h>
#include <string.h>
#include <unistd.h>

int main(void) {
    char path[PATH_MAX];
    const char target[] = "/dist/linux-v2/BuildCheck/BuildCheck";
    ssize_t n = readlink("/proc/self/exe", path, sizeof path);
    if (n > 0 && (size_t)n < sizeof path) {
        path[n] = '\0';
        char *slash = strrchr(path, '/');
        if (slash && sizeof target <= sizeof path - (size_t)(slash - path)) {
            memcpy(slash, target, sizeof target);
            execl(path, path, "--persistent", (char *)NULL);
            perror("BuildCheck V2");
        }
    }
    execl("/usr/bin/notify-send", "notify-send", "BuildCheck V2",
          "Cannot open the package. Keep this launcher in the project folder and check dist/linux-v2.",
          (char *)NULL);
    return 1;
}
