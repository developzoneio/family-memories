# Gives every photo of the speed tests its four files as hard links to the files of the 24 uploaded photos, and then
# removes their first names. 30,000 photos then take almost no space. Reads "source<tab>target" lines, with paths in
# the photo folder.
#
# Drawn pictures compress better than photos, so the small and middle files are first filled up to the sizes that are
# assumed for real ones (README.md). The large ones have their size already.
use strict;
use warnings;
use File::Basename qw(dirname);
use File::Path qw(make_path);

my $folder = '/data/photos';
my %sizes = ('-s.webp' => 30_000, '-m.webp' => 200_000);
my (%sources, %made);
my $count = 0;

# Adds a chunk that no browser reads: WebP is a RIFF file, which holds its own length.
sub fill_up {
    my ($path) = @_;
    my ($end) = $path =~ /(-[a-z]\.webp)$/ or return;
    my $missing = ($sizes{$end} // 0) - (-s $path);
    return if $missing < 8;
    $missing -= $missing % 2;
    open(my $file, '+<:raw', $path) or die "Cannot open $path: $!\n";
    seek($file, 0, 2);
    print $file 'JUNK', pack('V', $missing - 8), "\0" x ($missing - 8);
    my $length = tell($file);
    seek($file, 4, 0);
    print $file pack('V', $length - 8);
    close($file) or die "Cannot fill up $path: $!\n";
}

while (my $line = <STDIN>) {
    chomp $line;
    my ($source, $target) = split /\t/, $line;
    my $parent = dirname("$folder/$target");
    if (!$made{$parent}) {
        make_path($parent);
        $made{$parent} = 1;
    }
    fill_up("$folder/$source") if !$sources{$source};
    link("$folder/$source", "$folder/$target") or die "Cannot link $source to $target: $!\n";
    $sources{$source} = 1;
    $count++;
}

for my $source (keys %sources) {
    unlink("$folder/$source") or die "Cannot remove $source: $!\n";
}

print "  $count files linked to ", scalar(keys %sources), " source files\n";
