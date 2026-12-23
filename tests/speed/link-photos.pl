# Gives every photo of the speed tests its three files as hard links to the files of the 24 uploaded photos, and then
# removes their first names. 30,000 photos then take almost no space. Reads "source<tab>target" lines, with paths in
# the photo folder.
use strict;
use warnings;
use File::Basename qw(dirname);
use File::Path qw(make_path);

my $folder = '/data/photos';
my (%sources, %made);
my $count = 0;

while (my $line = <STDIN>) {
    chomp $line;
    my ($source, $target) = split /\t/, $line;
    my $parent = dirname("$folder/$target");
    if (!$made{$parent}) {
        make_path($parent);
        $made{$parent} = 1;
    }
    link("$folder/$source", "$folder/$target") or die "Cannot link $source to $target: $!\n";
    $sources{$source} = 1;
    $count++;
}

for my $source (keys %sources) {
    unlink("$folder/$source") or die "Cannot remove $source: $!\n";
}

print "  $count files linked to ", scalar(keys %sources), " source files\n";
