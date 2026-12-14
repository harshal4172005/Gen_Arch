-- Brand: the master workspace shows as "GenArch" (was "GenArch"). Only the display name changes; the id stays 'genarch'.
-- Safe to run twice; leaves a renamed workspace alone.
update showrooms set name = 'GenArch' where id = 'genarch' and name = 'GenArch';
